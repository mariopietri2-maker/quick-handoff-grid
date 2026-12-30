package com.freshdelivery.nativecustomer.ui

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Headset
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.PersonRemove
import androidx.compose.material.icons.outlined.RateReview
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.NotificationManagerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.freshdelivery.nativecustomer.AppPrefs
import com.freshdelivery.nativecustomer.BuildConfig
import com.freshdelivery.nativecustomer.data.GrowthAction
import com.freshdelivery.nativecustomer.data.StoreRow
import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshDivider
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshRose
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import com.freshdelivery.nativecustomer.ui.theme.FreshTealSoft

private enum class Sheet { Points, Invite, Favorites }
private enum class Ask { Edit, Language, Look, Password, Delete }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ProfileTab(
    state: CustomerUiState,
    onSaveProfile: (String, String) -> Unit,
    onSignOut: () -> Unit,
    onOpenSupport: () -> Unit,
    onOpenPayments: () -> Unit,
    onBackToHome: () -> Unit,
    onDeleteAccount: () -> Unit,
    onOpenFeedback: () -> Unit,
    onGoOrders: () -> Unit,
    onOpenAddresses: () -> Unit,
    onOpenStore: (StoreRow) -> Unit,
    onUsePointsCoupon: (String) -> Unit,
) {
    val ctx = LocalContext.current
    var sheet by remember { mutableStateOf<Sheet?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val name = state.profile?.full_name?.trim().orEmpty()
        .ifBlank { state.userEmail?.substringBefore("@") ?: tr("Φίλε του Fresh2GO") }
    val initials = name.split(Regex("\\s+")).filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }.ifBlank { "F" }
    val phone = state.profile?.phone.orEmpty()
    val phoneOk = phone.count { it.isDigit() } >= 10
    val favorites = state.stores.filter { it.id in state.favoriteStoreIds }
    val loyalty = state.loyalty?.takeIf { it.enabled }
    val invite = state.invite?.takeIf { it.enabled }

    Column(
        Modifier.fillMaxSize().background(FreshBg).statusBarsPadding().verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp).navigationBarsPadding().padding(bottom = 24.dp),
    ) {
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBackToHome) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, tr("Αρχική"), tint = FreshInk) }
            Text(tr("Λογαριασμός"), style = MaterialTheme.typography.headlineMedium)
        }

        Group {
            Row(Modifier.fillMaxWidth().clickable { ask = Ask.Edit }.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(52.dp).clip(CircleShape).background(FreshGreen), contentAlignment = Alignment.Center) {
                    Text(initials, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                }
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    listOfNotNull(state.userEmail, phone.takeIf { phoneOk }).forEach {
                        Text(it, color = FreshMuted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                Icon(Icons.Outlined.Edit, tr("Επεξεργασία"), tint = FreshGreen)
            }
            if (!phoneOk) {
                Surface(onClick = { ask = Ask.Edit }, color = FreshTealSoft, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        tr("Πρόσθεσε το κινητό σου, για να σε βρίσκει το κατάστημα στην παράδοση →"),
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                        color = FreshInk, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
        Spacer(Modifier.height(12.dp))

        if (loyalty != null) {
            Surface(onClick = { sheet = Sheet.Points }, color = FreshGreen, shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(horizontal = 18.dp, vertical = 14.dp)) {
                    Text(tr("Έχεις να ξοδέψεις"), color = Color.White, style = MaterialTheme.typography.bodyMedium)
                    Text(euro(loyalty.balance_euro), color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 32.sp, lineHeight = 38.sp)
                    val line = when {
                        loyalty.points <= 0L -> trf("Κάθε €10 φαγητού σου δίνουν %s για την επόμενη παραγγελία", euro(loyalty.per10))
                        loyalty.balance_euro < loyalty.min_use_euro -> trf("%s ακόμα και τα χρησιμοποιείς στο καλάθι", euro(loyalty.min_use_euro - loyalty.balance_euro))
                        else -> tr("Άνοιξε τον διακόπτη «Χρήση πόντων» στο καλάθι")
                    }
                    Text(line, color = Color.White, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = Color.White.copy(alpha = 0.35f))
                    Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(tr("Ιστορικό πόντων"), color = Color.White, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        Icon(Icons.Outlined.ChevronRight, null, tint = Color.White)
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        if (invite != null) {
            Group {
                val r = euroShort(invite.reward_euro)
                Item(
                    Icons.Outlined.LocalOffer, tr("Κάλεσε φίλο"),
                    when {
                        invite.completed > 0 -> trf("Φίλοι που παρήγγειλαν: %s · κέρδισες %s", invite.completed, euroShort(invite.earned_euro))
                        else -> trf("%s εκείνος, %s εσύ", r, r)
                    },
                ) { sheet = Sheet.Invite }
                if (invite.can_apply) {
                    Line()
                    FriendCode(invite.reward_euro, state.applyingInvite)
                }
            }
        }

        Title(tr("Τα δικά μου"))
        Group {
            Item(Icons.Outlined.Receipt, tr("Οι παραγγελίες μου"), onClick = onGoOrders)
            Line()
            Item(Icons.Outlined.FavoriteBorder, tr("Αγαπημένα"), favorites.joinToString(", ") { it.name.orEmpty().trim() }.ifBlank { null }) { sheet = Sheet.Favorites }
            Line()
            Item(Icons.Outlined.LocationOn, tr("Διευθύνσεις"), state.savedAddresses.joinToString(", ") { tr(it.label.orEmpty().ifBlank { "Σπίτι" }) }.ifBlank { null }, onClick = onOpenAddresses)
            Line()
            Item(Icons.Outlined.CreditCard, tr("Τρόποι πληρωμής"), state.savedCards.firstOrNull()?.last4?.let { "•••• $it" }, onClick = onOpenPayments)
        }

        Title(tr("Ρυθμίσεις"))
        Group {
            Item(Icons.Outlined.Language, tr("Γλώσσα"), value = languageName(AppPrefs.language(ctx))) { ask = Ask.Language }
            Line()
            Item(Icons.Outlined.DarkMode, tr("Εμφάνιση"), value = lookName(AppPrefs.look(ctx))) { ask = Ask.Look }
            Line()
            val on = notificationsOn()
            Item(
                Icons.Outlined.Notifications, tr("Ειδοποιήσεις παραγγελίας"),
                if (on) null else tr("Δεν θα μάθεις πότε έρχεται η παραγγελία σου"),
                value = if (on) tr("Ανοιχτές") else tr("Κλειστές"),
            ) {
                runCatching {
                    ctx.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName))
                }
            }
            Line()
            Item(Icons.Outlined.Lock, tr("Αλλαγή κωδικού")) { ask = Ask.Password }
        }

        Title(tr("Βοήθεια"))
        Group {
            Item(Icons.Outlined.Headset, tr("Βοήθεια με παραγγελία"), tr("Γράψε μας — σου απαντάμε εδώ, με ειδοποίηση"), onClick = onOpenSupport)
            Line()
            Item(Icons.Outlined.RateReview, tr("Πες μας τη γνώμη σου"), onClick = onOpenFeedback)
            Line()
            Item(Icons.Outlined.Description, tr("Όροι & απόρρητο")) {
                runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://fresh2go.gr/legal/terms"))) }
            }
        }

        Spacer(Modifier.height(18.dp))
        Group {
            Item(Icons.Outlined.Logout, tr("Αποσύνδεση"), onClick = onSignOut)
            Line()
            Item(Icons.Outlined.PersonRemove, tr("Διαγραφή λογαριασμού")) { if (!state.busy) ask = Ask.Delete }
        }
        Text(
            "Fresh2GO · v${BuildConfig.VERSION_NAME}",
            color = FreshMuted, style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
        )
    }

    sheet?.let { open ->
        ModalBottomSheet(onDismissRequest = { sheet = null }, containerColor = FreshBg) {
            when (open) {
                Sheet.Points -> PointsHistory(state)
                Sheet.Invite -> Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 28.dp)) {
                    if (invite != null) InviteCard(invite) { code -> sheet = null; onUsePointsCoupon(code) }
                }
                Sheet.Favorites -> Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 28.dp)) {
                    Text(tr("Αγαπημένα"), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(10.dp))
                    if (favorites.isEmpty()) Text(tr("Πάτα την καρδιά σε ένα κατάστημα και θα το βρίσκεις εδώ."), color = FreshMuted)
                    else Group {
                        favorites.forEachIndexed { i, s ->
                            if (i > 0) Line()
                            Item(Icons.Outlined.FavoriteBorder, s.name.orEmpty().trim(), if (isStoreOpenNow(s)) tr("Ανοιχτό") else storeClosedLabel(s)) {
                                sheet = null
                                onOpenStore(s)
                            }
                        }
                    }
                }
            }
        }
    }

    when (ask) {
        Ask.Edit -> EditProfile(state, onClose = { ask = null }, onSave = onSaveProfile)
        Ask.Language -> Choice(tr("Γλώσσα"), listOf("auto", "el", "en"), AppPrefs.language(ctx), ::languageName, { ask = null }) {
            AppPrefs.setLanguage(ctx, it)
            (ctx as? Activity)?.recreate()
        }
        Ask.Look -> Choice(tr("Εμφάνιση"), listOf("auto", "light", "dark"), AppPrefs.look(ctx), ::lookName, { ask = null }) {
            AppPrefs.setLook(ctx, it)
            (ctx as? Activity)?.recreate()
        }
        Ask.Password -> ChangePassword { ask = null }
        Ask.Delete -> AlertDialog(
            onDismissRequest = { ask = null },
            title = { Text(tr("Οριστική διαγραφή λογαριασμού;")) },
            text = { Text(tr("Διαγράφονται μόνιμα ο λογαριασμός και τα προσωπικά σου στοιχεία. Οι παλιές παραγγελίες κρατούνται ανώνυμα για λογιστικούς λόγους. Αυτό δεν αναιρείται.")) },
            confirmButton = {
                TextButton(onClick = { ask = null; onDeleteAccount() }) { Text(tr("Διαγραφή"), color = FreshRose, fontWeight = FontWeight.Bold) }
            },
            dismissButton = { TextButton(onClick = { ask = null }) { Text(tr("Άκυρο")) } },
        )
        null -> Unit
    }
}

private fun languageName(v: String) = when (v) { "el" -> "Ελληνικά"; "en" -> "English"; else -> tr("Όπως το κινητό") }
private fun lookName(v: String) = when (v) { "light" -> tr("Φωτεινή"); "dark" -> tr("Σκούρα"); else -> tr("Όπως το κινητό") }

/** Read again when the customer comes back from the phone's settings. */
@Composable
private fun notificationsOn(): Boolean {
    val ctx = LocalContext.current
    val owner = LocalLifecycleOwner.current
    var on by remember { mutableStateOf(NotificationManagerCompat.from(ctx).areNotificationsEnabled()) }
    DisposableEffect(owner) {
        val o = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_RESUME) on = NotificationManagerCompat.from(ctx).areNotificationsEnabled()
        }
        owner.lifecycle.addObserver(o)
        onDispose { owner.lifecycle.removeObserver(o) }
    }
    return on
}

@Composable
private fun Title(text: String) {
    Text(
        text, color = FreshMuted, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge,
        modifier = Modifier.padding(start = 4.dp, top = 18.dp, bottom = 8.dp),
    )
}

@Composable
private fun Group(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(FreshSurface), content = content)
}

@Composable
private fun Line() = HorizontalDivider(color = FreshDivider, modifier = Modifier.padding(start = 54.dp))

@Composable
private fun Item(icon: ImageVector, title: String, subtitle: String? = null, value: String? = null, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = FreshGreen, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold, color = FreshInk)
            if (subtitle != null) Text(subtitle, color = FreshMuted, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (value != null) Text(value, color = FreshMuted, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(start = 8.dp))
        else Icon(Icons.Outlined.ChevronRight, null, tint = FreshMuted)
    }
}

@Composable
private fun FriendCode(reward: Double, busy: Boolean) {
    val act = LocalGrowth.current
    var code by remember { mutableStateOf("") }
    Column(Modifier.padding(16.dp)) {
        Text(tr("Σε κάλεσε φίλος; Βάλε τον κωδικό του"), fontWeight = FontWeight.SemiBold, color = FreshInk)
        Text(trf("Παίρνεις %s έκπτωση στην πρώτη σου παραγγελία", euroShort(reward)), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = code,
                onValueChange = { v -> code = v.uppercase().filter { it.isLetterOrDigit() || it == '-' }.take(16) },
                singleLine = true, placeholder = { Text(tr("π.χ. F2GAB12CD")) },
                modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp),
            )
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = { act(GrowthAction.ApplyInvite(code)) }, enabled = !busy && code.length >= 5,
                shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
            ) {
                if (busy) CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(18.dp)) else Text("OK")
            }
        }
    }
}

@Composable
private fun Choice(title: String, options: List<String>, current: String, label: (String) -> String, onClose: () -> Unit, onPick: (String) -> Unit) {
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(title) },
        text = {
            Column {
                options.forEach { v ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { onClose(); if (v != current) onPick(v) }.heightIn(min = 48.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = v == current, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = FreshGreen))
                        Spacer(Modifier.width(12.dp))
                        Text(label(v), color = FreshInk)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text(tr("Κλείσιμο"), color = FreshGreen) } },
    )
}

@Composable
private fun EditProfile(state: CustomerUiState, onClose: () -> Unit, onSave: (String, String) -> Unit) {
    var name by remember { mutableStateOf(state.profile?.full_name.orEmpty()) }
    var phone by remember { mutableStateOf(state.profile?.phone.orEmpty()) }
    val phoneBad = phone.isNotBlank() && phone.count { it.isDigit() } < 10
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(tr("Τα στοιχεία μου")) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(name, { name = it }, label = { Text(tr("Ονοματεπώνυμο")) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    phone, { phone = it }, label = { Text(tr("Κινητό τηλέφωνο")) }, placeholder = { Text("69xxxxxxxx") }, singleLine = true,
                    isError = phoneBad, supportingText = if (phoneBad) { { Text(tr("Γράψε όλο το κινητό (10 ψηφία)")) } } else null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(name.trim(), phone.trim()); onClose() }, enabled = !state.savingProfile && name.isNotBlank() && !phoneBad) {
                Text(tr("Αποθήκευση"), fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = { TextButton(onClick = onClose) { Text(tr("Άκυρο")) } },
    )
}

@Composable
private fun ChangePassword(onClose: () -> Unit) {
    val act = LocalGrowth.current
    var a by remember { mutableStateOf("") }
    var b by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = { if (!busy) onClose() },
        title = { Text(tr("Αλλαγή κωδικού")) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                val keys = KeyboardOptions(keyboardType = KeyboardType.Password)
                OutlinedTextField(a, { a = it; error = null }, label = { Text(tr("Νέος κωδικός")) }, singleLine = true, visualTransformation = PasswordVisualTransformation(), keyboardOptions = keys, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(b, { b = it; error = null }, label = { Text(tr("Ξανά ο νέος κωδικός")) }, singleLine = true, visualTransformation = PasswordVisualTransformation(), keyboardOptions = keys, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(
                enabled = !busy,
                onClick = {
                    error = when {
                        a.length < 8 -> tr("Βάλε τουλάχιστον 8 χαρακτήρες")
                        a != b -> tr("Οι δύο κωδικοί δεν είναι ίδιοι")
                        else -> null
                    }
                    if (error == null) {
                        busy = true
                        act(GrowthAction.ChangePassword(a) { e -> busy = false; if (e == null) onClose() else error = e })
                    }
                },
            ) { Text(if (busy) "…" else tr("Αλλαγή"), fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onClose, enabled = !busy) { Text(tr("Άκυρο")) } },
    )
}
