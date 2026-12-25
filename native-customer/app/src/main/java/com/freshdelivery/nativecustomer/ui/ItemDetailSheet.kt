package com.freshdelivery.nativecustomer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.freshdelivery.nativecustomer.data.MenuItemRow
import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshChip
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshPlaceholder

/** Tapping a dish opens it big: photo, description, diet info and a fixed «Προσθήκη · €X» button. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ItemDetailSheet(item: MenuItemRow, onClose: () -> Unit, onAdd: () -> Unit) {
    val available = item.is_available != false
    ModalBottomSheet(
        onDismissRequest = onClose,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = FreshBg,
        dragHandle = null,
    ) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding()) {
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(260.dp)
                        .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                        .background(FreshPlaceholder),
                    contentAlignment = Alignment.Center,
                ) {
                    if (!item.image_url.isNullOrBlank()) {
                        AsyncImage(
                            model = item.image_url,
                            contentDescription = item.name,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    } else {
                        Icon(Icons.Outlined.ShoppingBag, null, tint = FreshMuted, modifier = Modifier.size(48.dp))
                    }
                    Box(
                        Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 10.dp)
                            .size(width = 42.dp, height = 5.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(Color.White.copy(alpha = 0.85f)),
                    )
                }
                Column(Modifier.padding(horizontal = 20.dp, vertical = 16.dp)) {
                    Text(item.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold, color = FreshInk)
                    Spacer(Modifier.height(4.dp))
                    Text("€" + "%.2f".format(item.price), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = FreshGreenDark)
                    item.description?.takeIf { it.isNotBlank() }?.let {
                        Spacer(Modifier.height(10.dp))
                        Text(it, style = MaterialTheme.typography.bodyLarge, color = FreshMuted)
                    }
                    val diet = buildList {
                        if (item.is_vegan == true) add("🌱 " + tr("Vegan"))
                        else if (item.is_vegetarian == true) add("🥦 " + tr("Χορτοφαγικό"))
                        if (item.is_gluten_free == true) add("🌾 " + tr("Χωρίς γλουτένη"))
                        val spicy = item.spicy_level ?: 0
                        if (spicy > 0) add("🌶️".repeat(spicy.coerceAtMost(3)) + " " + tr("Καυτερό"))
                    }
                    if (diet.isNotEmpty()) {
                        Spacer(Modifier.height(12.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            diet.forEach { d ->
                                Surface(color = FreshGreenSoft, shape = RoundedCornerShape(10.dp)) {
                                    Text(d, color = FreshGreenDark, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp))
                                }
                            }
                        }
                    }
                    item.allergens?.filter { it.isNotBlank() }?.takeIf { it.isNotEmpty() }?.let { al ->
                        Spacer(Modifier.height(12.dp))
                        Surface(color = FreshChip, shape = RoundedCornerShape(12.dp)) {
                            Text(
                                tr("Αλλεργιογόνα") + ": " + al.joinToString(", "),
                                style = MaterialTheme.typography.bodySmall,
                                color = FreshInk,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            )
                        }
                    }
                }
            }
            Button(
                onClick = onAdd,
                enabled = available,
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEA580C), contentColor = Color.White),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp).height(54.dp),
            ) {
                Text(
                    if (available) tr("Προσθήκη") + " · €" + "%.2f".format(item.price) else tr("Μη διαθέσιμο"),
                    fontWeight = FontWeight.ExtraBold,
                    style = MaterialTheme.typography.titleMedium,
                )
            }
        }
    }
}
