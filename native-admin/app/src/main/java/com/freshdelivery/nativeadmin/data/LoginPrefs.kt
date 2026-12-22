package com.freshdelivery.nativeadmin.data

import android.content.Context

/**
 * Remembers only the last admin email. The password is never stored: the Supabase session already
 * keeps the admin signed in between launches. Older versions saved the password in plain text, so
 * [forgetLegacyPassword] wipes it on startup.
 */
object LoginPrefs {
    private const val PREFS = "admin_login_prefs"
    private const val KEY_EMAIL = "email"
    private const val KEY_LEGACY_PASSWORD = "password"
    private const val KEY_REMEMBER = "remember"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun save(context: Context, email: String, remember: Boolean = true) {
        prefs(context).edit()
            .putBoolean(KEY_REMEMBER, remember)
            .putString(KEY_EMAIL, if (remember) email.trim() else "")
            .remove(KEY_LEGACY_PASSWORD)
            .apply()
    }

    fun loadEmail(context: Context): String = prefs(context).getString(KEY_EMAIL, "") ?: ""

    fun isRemember(context: Context): Boolean = prefs(context).getBoolean(KEY_REMEMBER, true)

    fun forgetLegacyPassword(context: Context) {
        val p = prefs(context)
        if (p.contains(KEY_LEGACY_PASSWORD)) p.edit().remove(KEY_LEGACY_PASSWORD).apply()
    }

    fun clear(context: Context) {
        prefs(context).edit().clear().apply()
    }
}
