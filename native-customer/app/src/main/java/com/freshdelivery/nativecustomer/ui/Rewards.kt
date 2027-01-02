package com.freshdelivery.nativecustomer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.freshdelivery.nativecustomer.data.GrowthAction
import com.freshdelivery.nativecustomer.data.PointsEntry
import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshDivider
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface

/** Reserved code: the server takes the discount from the customer's points. */
internal const val POINTS_CODE = "ΠΟΝΤΟΙ"

/** Invite codes the server makes: F2G and six letters or digits. */
internal val INVITE_CODE = Regex("F2G[A-Z0-9]{6}", RegexOption.IGNORE_CASE)

internal fun euro(v: Double): String = "€" + "%.2f".format(java.util.Locale.US, v).replace('.', ',')

/** €3 instead of €3,00 for round amounts. */
internal fun euroShort(v: Double): String = if (v % 1.0 == 0.0) "€${v.toInt()}" else euro(v)

/** Offers and the free drink take no discount code (same rule as place_order). */
internal fun cartHasOffer(state: CustomerUiState): Boolean {
    val category = (state.searchItems + state.menu).associate { it.id to it.category.orEmpty() }
    return state.cart.any { line ->
        category[line.menuItemId].orEmpty().trim().startsWith("!") || line.options.any { it.group.startsWith("Δώρο αναψυκτικό") }
    }
}

/** Basket: what the customer can spend, one switch each; only one per order. */
@Composable
internal fun BasketRewards(state: CustomerUiState) {
    val act = LocalGrowth.current
    val loyalty = state.loyalty?.takeIf { it.enabled }
    val offer = cartHasOffer(state)
    val applied = state.promoCodeApplied

    class Reward(val kind: String, val code: String, val icon: ImageVector, val title: String, val ready: String, val min: Double, val hint: String?)

    val list = buildList {
        val friend = state.invite?.unused_code
        if (friend != null) add(
            Reward("friend", friend, Icons.Outlined.LocalOffer, trf("%s δώρο από φίλο", euroShort(state.invite?.reward_euro ?: 3.0)), tr("Για αυτή την παραγγελία"), state.invite?.min_order ?: 10.0, null),
        )
        val coupon = loyalty?.coupon_code
        if (coupon != null) add(
            Reward("coupon", coupon, Icons.Outlined.Star, trf("Κουπόνι πόντων −%s", euroShort(loyalty.coupon_euro ?: 3.0)), tr("Για αυτή την παραγγελία"), loyalty.coupon_min_order ?: 10.0, null),
        )
        if (loyalty != null && loyalty.balance_euro > 0) add(
            Reward(
                "points", POINTS_CODE, Icons.Outlined.Star, tr("Χρήση πόντων"), trf("Έχεις %s", euro(loyalty.balance_euro)), loyalty.redeem_min_order,
                if (loyalty.balance_euro < loyalty.min_use_euro) trf("Έχεις %s · τα χρησιμοποιείς από %s", euro(loyalty.balance_euro), euroShort(loyalty.min_use_euro)) else null,
            ),
        )
    }
    if (list.isEmpty()) return
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(FreshSurface)) {
        list.forEachIndexed { i, r ->
            if (i > 0) HorizontalDivider(color = FreshDivider, modifier = Modifier.padding(start = 48.dp))
            val on = applied == r.code
            val blocked = r.hint ?: when {
                offer -> tr("Δεν συνδυάζεται με προσφορές")
                state.cartSubtotal < r.min -> trf("Για παραγγελία από %s", euroShort(r.min))
                else -> null
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(r.icon, null, tint = FreshGreen, modifier = Modifier.size(22.dp))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(r.title, fontWeight = FontWeight.Bold, color = FreshInk)
                    Text(blocked ?: r.ready, color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                }
                Switch(
                    checked = on,
                    enabled = on || blocked == null,
                    onCheckedChange = { act(GrowthAction.UseReward(if (it) r.kind else null)) },
                    colors = SwitchDefaults.colors(checkedTrackColor = FreshGreen, checkedThumbColor = Color.White),
                )
            }
        }
    }
    Spacer(Modifier.height(12.dp))
}

private fun pointsReason(e: PointsEntry): String = when (e.reason) {
    "order_delivered" -> trf("Παραγγελία · %s", e.store ?: "Fresh2GO")
    "points_used" -> trf("Έκπτωση · %s", e.store ?: "Fresh2GO")
    "points_returned" -> tr("Επιστροφή, η παραγγελία ακυρώθηκε ή άλλαξε")
    "refund_clawback" -> tr("Επιστροφή χρημάτων")
    "redeemed" -> tr("Έγιναν κουπόνι")
    else -> tr("Αλλαγή από το Fresh2GO")
}

/** Sheet: how points work and every change. */
@Composable
internal fun PointsHistory(state: CustomerUiState) {
    val act = LocalGrowth.current
    LaunchedEffect(Unit) { act(GrowthAction.LoadPoints) }
    val l = state.loyalty ?: return
    val day = java.time.format.DateTimeFormatter.ofPattern("d/M")
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp)) {
        Text(trf("Έχεις %s", euro(l.balance_euro)), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold, color = FreshInk)
        Text(trf("%s πόντοι", l.points), color = FreshMuted)
        Spacer(Modifier.height(12.dp))
        Text(
            trf(
                "Κάθε €10 φαγητού σου δίνουν %s, μόλις παραδοθεί η παραγγελία. Τα χρησιμοποιείς από %s, σε παραγγελία από %s, με έναν διακόπτη στο καλάθι. Δεν συνδυάζονται με προσφορές ή κωδικούς.",
                euro(l.per10), euroShort(l.min_use_euro), euroShort(l.redeem_min_order),
            ),
            color = FreshMuted, style = MaterialTheme.typography.bodySmall,
        )
        Spacer(Modifier.height(16.dp))
        val rows = state.pointsHistory
        when {
            rows == null -> CircularProgressIndicator(color = FreshGreen, modifier = Modifier.size(24.dp).align(Alignment.CenterHorizontally))
            rows.isEmpty() -> Text(tr("Εδώ θα βλέπεις τους πόντους κάθε παραγγελίας."), color = FreshInk)
            else -> rows.forEachIndexed { i, e ->
                if (i > 0) HorizontalDivider(color = FreshDivider)
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(pointsReason(e), color = FreshInk, fontWeight = FontWeight.SemiBold)
                        val date = runCatching {
                            java.time.OffsetDateTime.parse(e.created_at).atZoneSameInstant(java.time.ZoneId.systemDefault()).format(day)
                        }.getOrDefault("")
                        Text(date, color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                    }
                    Text(
                        (if (e.points > 0) "+" else "−") + euro(kotlin.math.abs(e.points) * l.point_euro),
                        fontWeight = FontWeight.Bold,
                        color = if (e.points > 0) FreshGreenDark else FreshInk,
                    )
                }
            }
        }
    }
}
