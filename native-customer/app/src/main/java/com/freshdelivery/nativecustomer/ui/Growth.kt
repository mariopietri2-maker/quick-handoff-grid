@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshRose
import com.freshdelivery.nativecustomer.ui.theme.FreshPalette
import com.freshdelivery.nativecustomer.ui.theme.FreshGold
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.freshdelivery.nativecustomer.data.GrowthAction
import com.freshdelivery.nativecustomer.data.InviteStatus
import com.freshdelivery.nativecustomer.data.MenuItemRow
import com.freshdelivery.nativecustomer.data.StoreRow
import com.freshdelivery.nativecustomer.ui.theme.FreshChip
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

/** Pickup / order-for-later / invite actions, provided once in MainActivity. */
val LocalGrowth = staticCompositionLocalOf<(GrowthAction) -> Unit> { {} }

private val HHMM = DateTimeFormatter.ofPattern("HH:mm")
private const val PLAY_URL = "https://play.google.com/store/apps/details?id=com.freshdelivery.customer"

internal fun scheduledLabel(iso: String?): String? = iso?.let {
    runCatching {
        val t = OffsetDateTime.parse(it).atZoneSameInstant(ZoneId.of("Europe/Athens"))
        val today = ZonedDateTime.now(ZoneId.of("Europe/Athens")).toLocalDate()
        (if (t.toLocalDate() != today) "αύριο " else "") + t.format(HHMM)
    }.getOrNull()
}

/** Delivery vs pickup, and now vs later — shown at the top of the checkout. */
@Composable
internal fun FulfilmentAndTimeSection(
    fulfilment: String,
    scheduledFor: String?,
    store: StoreRow?,
    deliveryFee: Double,
) {
    val act = LocalGrowth.current
    val pickupAllowed = store?.pickup_enabled != false
    val pickup = pickupAllowed && fulfilment == "pickup"
    Column(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
        if (pickupAllowed) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(FreshChip)
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ModeTab(
                    title = tr("🛵 Παράδοση"),
                    sub = if (deliveryFee > 0) "€%.2f".format(deliveryFee) else tr("δωρεάν"),
                    selected = !pickup,
                    modifier = Modifier.weight(1f),
                ) { act(GrowthAction.SetFulfilment("delivery")) }
                ModeTab(
                    title = tr("🛍️ Παραλαβή"),
                    sub = tr("χωρίς κόστος"),
                    selected = pickup,
                    modifier = Modifier.weight(1f),
                ) { act(GrowthAction.SetFulfilment("pickup")) }
            }
            if (pickup) {
                Spacer(Modifier.height(8.dp))
                Surface(color = FreshGreenSoft, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(trf("Παραλαβή από %s", store?.name?.trim() ?: "το κατάστημα"), fontWeight = FontWeight.Bold, color = FreshInk)
                        store?.address?.takeIf { it.isNotBlank() }?.let {
                            Text(it, color = FreshGreenDark, style = MaterialTheme.typography.bodySmall)
                        }
                        Text(
                            tr("Θα σου στείλουμε ειδοποίηση μόλις είναι έτοιμη. Πες το όνομά σου στο κατάστημα."),
                            color = FreshMuted,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        val slots = remember(store?.id, store?.opening_hours, store?.status_override) {
            store?.let { scheduleSlots(it) }.orEmpty()
        }
        if (slots.isNotEmpty() || scheduledFor != null) {
            Text(if (pickup) tr("Πότε θα την παραλάβεις;") else tr("Πότε τη θέλεις;"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(8.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item {
                    TimeChip("Τώρα", selected = scheduledFor == null) { act(GrowthAction.SetSchedule(null)) }
                }
                items(slots, key = { it.toEpochSecond() }) { t ->
                    val iso = t.toOffsetDateTime().toString()
                    val today = ZonedDateTime.now(ZoneId.of("Europe/Athens")).toLocalDate()
                    val label = (if (t.toLocalDate() != today) "αύριο " else "") + t.format(HHMM)
                    val selected = scheduledFor != null && runCatching {
                        OffsetDateTime.parse(scheduledFor).toInstant() == t.toInstant()
                    }.getOrDefault(false)
                    TimeChip(label, selected = selected) { act(GrowthAction.SetSchedule(iso)) }
                }
            }
            scheduledLabel(scheduledFor)?.let {
                Spacer(Modifier.height(6.dp))
                Text(
                    if (pickup) trf("Θα είναι έτοιμη για παραλαβή γύρω στις %s", it) else trf("Θα έρθει γύρω στις %s", it),
                    color = FreshGreenDark,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}

@Composable
private fun ModeTab(title: String, sub: String, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier
            .clip(RoundedCornerShape(12.dp))
            .background(if (selected) FreshSurface else Color.Transparent)
            .then(if (selected) Modifier.border(1.5.dp, FreshGreen, RoundedCornerShape(12.dp)) else Modifier)
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, fontWeight = FontWeight.Bold, color = if (selected) FreshInk else FreshMuted)
        Text(sub, style = MaterialTheme.typography.labelSmall, color = if (selected) FreshGreenDark else FreshMuted)
    }
}

@Composable
private fun TimeChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        color = if (selected) FreshGreen else FreshChip,
        shape = RoundedCornerShape(12.dp),
    ) {
        Text(
            label,
            color = if (selected) Color.White else FreshInk,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
        )
    }
}

/** Account screen: your code, share, progress; and (for new customers) "I have a friend's code". */
@Composable
internal fun InviteCard(invite: InviteStatus, applying: Boolean, onUseCode: (String) -> Unit) {
    if (!invite.enabled) return
    val act = LocalGrowth.current
    val ctx = LocalContext.current
    val euro = "%.0f".format(invite.reward_euro)
    val code = invite.code
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(Color(0xFFEA580C), Color(0xFFF97316))))
            .padding(16.dp),
    ) {
        Text(trf("Κάλεσε φίλους · κερδίστε €%s", euro), color = Color.White, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
        Text(
            trf("Ο φίλος σου παίρνει €%s στην πρώτη του παραγγελία. Εσύ παίρνεις €%s μόλις την παραλάβει.", euro, euro),
            color = Color.White.copy(alpha = 0.9f),
            style = MaterialTheme.typography.bodySmall,
        )
        if (code != null) {
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(color = FreshSurface, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f)) {
                    Text(
                        code,
                        color = FreshInk,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp,
                        letterSpacing = 1.sp,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
                Spacer(Modifier.width(8.dp))
                OutlinedButton(
                    onClick = { copyText(ctx, code) },
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                ) { Text(tr("Αντιγραφή")) }
            }
            Spacer(Modifier.height(8.dp))
            Button(
                onClick = {
                    val msg = trf("Παράγγειλε φαγητό στα Γιάννενα με το Fresh2GO και πάρε €%s έκπτωση στην πρώτη σου παραγγελία ", euro) +
                        "με τον κωδικό μου $code (από €%.0f). $PLAY_URL".format(invite.min_order)
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, msg)
                    }
                    runCatching { ctx.startActivity(Intent.createChooser(send, tr("Στείλε την πρόσκληση"))) }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(containerColor = FreshSurface, contentColor = FreshGreenDark),
            ) { Text(tr("Στείλε σε φίλους"), fontWeight = FontWeight.Bold) }
        }
        if (invite.invited > 0) {
            Spacer(Modifier.height(8.dp))
            Text(
                "Ήρθαν ${invite.invited} · παρήγγειλαν ${invite.completed} · κέρδισες €%.0f".format(invite.earned_euro),
                color = Color.White,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
            )
        }
        invite.unused_code?.let { c ->
            Spacer(Modifier.height(10.dp))
            Surface(onClick = { onUseCode(c) }, color = FreshSurface.copy(alpha = 0.18f), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("🎁", fontSize = 18.sp)
                    Spacer(Modifier.width(8.dp))
                    Column(Modifier.weight(1f)) {
                        Text(trf("Έχεις κωδικό %s (−€%s)", c, euro), color = Color.White, fontWeight = FontWeight.Bold)
                        Text(tr("Για παραγγελία από €%.0f · πάτα για χρήση στο καλάθι").format(invite.min_order), color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        // Always show code entry so friends can apply a referral easily (like Wolt / efood)
        var friend by remember { mutableStateOf("") }
        Spacer(Modifier.height(12.dp))
        Surface(color = FreshSurface, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp)) {
                Text(tr("Σε κάλεσε φίλος; Βάλε τον κωδικό του"), fontWeight = FontWeight.Bold, color = FreshInk)
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = friend,
                        onValueChange = { friend = it.uppercase().filter { ch -> ch.isLetterOrDigit() || ch == '-' }.take(16) },
                        singleLine = true,
                        placeholder = { Text(tr("π.χ. F2GAB12CD")) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = { act(GrowthAction.ApplyInvite(friend)) },
                        enabled = !applying && friend.length >= 5,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                    ) { Text(if (applying) "…" else "OK") }
                }
            }
        }
    }
}

private fun copyText(ctx: Context, text: String) {
    runCatching {
        val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("code", text))
        Toast.makeText(ctx, tr("Αντιγράφηκε"), Toast.LENGTH_SHORT).show()
    }
}

private val ALLERGEN_EL = mapOf(
    "gluten" to tr("Γλουτένη"), "dairy" to tr("Γαλακτοκομικά"), "milk" to tr("Γαλακτοκομικά"), "eggs" to tr("Αυγά"), "egg" to tr("Αυγά"),
    "nuts" to tr("Ξηροί καρποί"), "peanuts" to tr("Φιστίκια"), "soy" to tr("Σόγια"), "fish" to tr("Ψάρι"), "shellfish" to tr("Οστρακοειδή"),
    "sesame" to tr("Σουσάμι"), "mustard" to tr("Μουστάρδα"), "celery" to tr("Σέλινο"), "sulphites" to tr("Θειώδη"), "lupin" to tr("Λούπινο"),
    "molluscs" to tr("Μαλάκια"),
)

internal fun allergenLabel(key: String): String = ALLERGEN_EL[key.lowercase()] ?: key

/** Vegan / vegetarian / gluten-free / spicy tags and allergens under a dish. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DishTags(item: MenuItemRow) {
    val tags = buildList {
        val green = if (FreshPalette.dark) Color(0xFF4ADE80) else Color(0xFF15803D)
        val brown = if (FreshPalette.dark) FreshGold else Color(0xFFB45309)
        if (item.is_vegan == true) add("🌱 " + tr("Vegan") to green)
        else if (item.is_vegetarian == true) add("🥗 " + tr("Χορτοφαγικό") to green)
        if (item.is_gluten_free == true) add("🌾 " + tr("Χωρίς γλουτένη") to brown)
        val sp = (item.spicy_level ?: 0).coerceIn(0, 3)
        if (sp > 0) add("🌶".repeat(sp) + tr(" Καυτερό") to if (FreshPalette.dark) FreshRose else Color(0xFFBE123C))
    }
    val allergens = item.allergens.orEmpty().filter { it.isNotBlank() }
    if (tags.isEmpty() && allergens.isEmpty()) return
    Spacer(Modifier.height(4.dp))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        tags.forEach { (t, c) ->
            Box(Modifier.clip(RoundedCornerShape(8.dp)).background(c.copy(alpha = 0.1f)).padding(horizontal = 6.dp, vertical = 2.dp)) {
                Text(t, color = c, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold)
            }
        }
        if (allergens.isNotEmpty()) {
            Box(Modifier.clip(RoundedCornerShape(8.dp)).background(Color(0xFFF59E0B).copy(alpha = 0.12f)).padding(horizontal = 6.dp, vertical = 2.dp)) {
                Text(
                    tr("⚠️ Περιέχει: ") + allergens.joinToString(", ") { allergenLabel(it) },
                    color = if (FreshPalette.dark) FreshGold else Color(0xFF92400E),
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}
