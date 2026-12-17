#!/usr/bin/env python3
"""Harden native customer session: no logout on transient NotAuthenticated."""
from pathlib import Path

p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerViewModel.kt")
t = p.read_text(encoding="utf-8")
if "fun lastKnownUserId()" in t and "clearSessionPrefs()" in t:
    print("already_patched")
    raise SystemExit(0)

if "fun lastKnownUserId()" not in t:
    marker = "    fun signOut() {"
    helpers = """    private fun sessionPrefs() =
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)

    private fun rememberUserId(uid: String) {
        sessionPrefs().edit().putString("last_user_id", uid).apply()
    }

    private fun lastKnownUserId(): String? =
        sessionPrefs().getString("last_user_id", null)?.takeIf { it.isNotBlank() }

    private fun clearSessionPrefs() {
        sessionPrefs().edit().remove("last_user_id").apply()
    }

    """
    if marker not in t:
        print("MISS signOut")
        raise SystemExit(1)
    t = t.replace(marker, helpers + marker, 1)

if "rememberUserId(uid)" not in t:
    t = t.replace(
        """                    is SessionStatus.Authenticated -> {
                        val uid = status.session.user?.id
                        _state.value = _state.value.copy(
                            bootstrapping = false,
                            signedIn = true,
                            userId = uid,
                        )
                        if (uid != null) onSignedIn(uid)
                    }""",
        """                    is SessionStatus.Authenticated -> {
                        val uid = status.session.user?.id
                        if (uid != null) rememberUserId(uid)
                        _state.value = _state.value.copy(
                            bootstrapping = false,
                            signedIn = true,
                            userId = uid,
                        )
                        if (uid != null) onSignedIn(uid)
                    }""",
        1,
    )

start = t.find("is SessionStatus.NotAuthenticated -> {")
end = t.find("is SessionStatus.Initializing -> {")
if start < 0 or end < 0:
    print("MISS session status block")
    raise SystemExit(1)
end2 = t.find("else -> Unit", end)
end2 = t.find("\n", end2) + 1
new = """is SessionStatus.NotAuthenticated -> {
                        // ONLY explicit sign-out may clear the session UI.
                        val explicitSignOut = runCatching { status.isSignOut }.getOrDefault(false)
                        if (explicitSignOut) {
                            clearSessionPrefs()
                            pollJob?.cancel()
                            ordersRealtimeJob?.cancel()
                            driverRealtimeJob?.cancel()
                            driverChannelFor = null
                            liveChatJob?.cancel()
                            liveChatJob = null
                            liveChatSessionJob?.cancel()
                            liveChatSessionJob = null
                            ticketJob?.cancel()
                            ticketJob = null
                            repo.unsubscribeAll()
                            val gameActive = _state.value.gameActive
                            val cards = _state.value.cards
                            _state.value = CustomerUiState(bootstrapping = false, signedIn = false).copy(
                                gameActive = gameActive,
                                cards = cards,
                                gameShow = rollDailyGameShow(),
                            )
                        } else {
                            if (_state.value.signedIn || lastKnownUserId() != null) {
                                val cachedUid = _state.value.userId ?: lastKnownUserId()
                                if (!_state.value.signedIn && cachedUid != null) {
                                    _state.value = _state.value.copy(
                                        signedIn = true,
                                        userId = cachedUid,
                                        bootstrapping = false,
                                    )
                                }
                                viewModelScope.launch {
                                    kotlinx.coroutines.delay(800)
                                    runCatching { SupabaseModule.client.auth.refreshCurrentSession() }
                                    kotlinx.coroutines.delay(2000)
                                    runCatching { SupabaseModule.client.auth.refreshCurrentSession() }
                                    kotlinx.coroutines.delay(4000)
                                    runCatching { SupabaseModule.client.auth.refreshCurrentSession() }
                                }
                            } else if (_state.value.bootstrapping) {
                                viewModelScope.launch {
                                    kotlinx.coroutines.delay(1200)
                                    runCatching { SupabaseModule.client.auth.refreshCurrentSession() }
                                    kotlinx.coroutines.delay(2500)
                                    val still = SupabaseModule.client.auth.currentSessionOrNull()
                                    if (still == null && _state.value.bootstrapping && lastKnownUserId() == null) {
                                        _state.value = _state.value.copy(bootstrapping = false, signedIn = false)
                                    } else if (still == null && lastKnownUserId() != null) {
                                        val uid = lastKnownUserId()
                                        _state.value = _state.value.copy(
                                            bootstrapping = false,
                                            signedIn = true,
                                            userId = uid,
                                        )
                                        kotlinx.coroutines.delay(8000)
                                        runCatching { SupabaseModule.client.auth.refreshCurrentSession() }
                                    }
                                }
                            }
                        }
                    }
                    is SessionStatus.RefreshFailure -> {
                        _state.value = _state.value.copy(bootstrapping = false)
                        viewModelScope.launch {
                            repeat(5) {
                                kotlinx.coroutines.delay(1500L * (it + 1))
                                runCatching { SupabaseModule.client.auth.refreshCurrentSession() }
                            }
                        }
                    }
                    is SessionStatus.Initializing -> {
                        // Loading or returning from background. Do not clear the session.
                    }
                    else -> Unit
"""
t = t[:start] + new + t[end2:]

if "clearSessionPrefs()" not in t[t.find("fun signOut()"): t.find("fun signOut()") + 350]:
    t = t.replace(
        "fun signOut() {\n        viewModelScope.launch {\n            runCatching { repo.signOut() }",
        "fun signOut() {\n        viewModelScope.launch {\n            clearSessionPrefs()\n            runCatching { repo.signOut() }",
        1,
    )

p.write_text(t, encoding="utf-8")
print("patched_ok")
