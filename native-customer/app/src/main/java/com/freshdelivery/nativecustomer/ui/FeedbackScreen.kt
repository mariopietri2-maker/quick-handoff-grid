package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import com.freshdelivery.nativecustomer.ui.theme.FreshSand
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted

private val FEEDBACK_KINDS get() = listOf(
    "idea" to tr("💡 Ιδέα"),
    "problem" to tr("🐞 Κάτι δεν δουλεύει"),
    "praise" to tr("❤️ Μου αρέσει"),
    "store" to tr("🏪 Πρότεινε κατάστημα"),
    "other" to tr("Άλλο"),
)

/** "Πες μας τη γνώμη σου": stars + kind + text. Separate from support (no reply expected). */
@Composable
fun FeedbackScreen(
    state: CustomerUiState,
    onBack: () -> Unit,
    onSubmit: (Int?, String, String) -> Unit,
) {
    var rating by remember { mutableStateOf<Int?>(null) }
    var kind by remember { mutableStateOf("idea") }
    var text by remember { mutableStateOf("") }

    Column(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .padding(horizontal = 16.dp),
    ) {
        Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = tr("Πίσω"), tint = FreshInk)
            }
            Column(Modifier.weight(1f)) {
                Text(tr("Πες μας τη γνώμη σου"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text(tr("Τη διαβάζουμε όλη — μας βοηθά να γίνουμε καλύτεροι"), style = MaterialTheme.typography.bodySmall, color = FreshMuted)
            }
        }

        if (state.feedbackSent) {
            Column(
                Modifier.weight(1f).fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Box(Modifier.size(64.dp).background(FreshGreenSoft, CircleShape), contentAlignment = Alignment.Center) {
                    Text("✓", color = FreshGreenDark, fontSize = 30.sp, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.height(12.dp))
                Text(tr("Ευχαριστούμε!"), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold, color = FreshInk)
                Spacer(Modifier.height(4.dp))
                Text(
                    tr("Λάβαμε τη γνώμη σου. Αν χρειάζεσαι βοήθεια με κάποια παραγγελία, γράψε μας από τη Βοήθεια."),
                    color = FreshMuted,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(20.dp))
                Button(
                    onClick = onBack,
                    colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) { Text(tr("Τέλος"), fontWeight = FontWeight.Bold) }
            }
            return@Column
        }

        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            Spacer(Modifier.height(8.dp))
            Text(tr("Πώς σου φαίνεται το Fresh2GO;"), fontWeight = FontWeight.Bold, color = FreshInk)
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                (1..5).forEach { n ->
                    val on = (rating ?: 0) >= n
                    Text(
                        if (on) "★" else "☆",
                        fontSize = 40.sp,
                        color = if (on) Color(0xFFF59E0B) else Color(0xFFD6CFC6),
                        modifier = Modifier.clickable { rating = n }.padding(4.dp),
                    )
                }
            }
            Text(
                when (rating) {
                    1 -> tr("Πολύ κακή εμπειρία")
                    2 -> tr("Κακή")
                    3 -> tr("Μέτρια")
                    4 -> tr("Καλή")
                    5 -> tr("Τέλεια!")
                    else -> tr("Πάτα ένα αστέρι")
                },
                color = FreshMuted,
                style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(18.dp))
            Text(tr("Τι θέλεις να μας πεις;"), fontWeight = FontWeight.Bold, color = FreshInk)
            Spacer(Modifier.height(8.dp))
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FEEDBACK_KINDS.forEach { (key, label) ->
                    val sel = kind == key
                    Surface(
                        onClick = { kind = key },
                        color = if (sel) FreshGreenSoft else FreshSurface,
                        shape = RoundedCornerShape(999.dp),
                        border = androidx.compose.foundation.BorderStroke(if (sel) 1.5.dp else 1.dp, if (sel) FreshGreen else FreshSand),
                    ) {
                        Text(
                            label,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                            fontWeight = if (sel) FontWeight.Bold else FontWeight.Medium,
                            color = if (sel) FreshGreenDark else FreshInk,
                        )
                    }
                }
            }

            Spacer(Modifier.height(14.dp))
            OutlinedTextField(
                value = text,
                onValueChange = { if (it.length <= 2000) text = it },
                placeholder = {
                    Text(
                        when (kind) {
                            "store" -> tr("Ποιο μαγαζί θα ήθελες να δεις στο Fresh2GO;")
                            "problem" -> tr("Τι έγινε και πού; Π.χ. «στο καλάθι δεν αλλάζει η ποσότητα»")
                            else -> tr("Γράψε ελεύθερα…")
                        },
                    )
                },
                minLines = 5,
                maxLines = 10,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = FreshGreen,
                    cursorColor = FreshGreen,
                    focusedContainerColor = FreshSurface,
                    unfocusedContainerColor = FreshSurface,
                ),
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
            Text(
                tr("Για πρόβλημα με παραγγελία που θέλει απάντηση, χρησιμοποίησε τη Βοήθεια — εκεί σου απαντάμε."),
                color = FreshMuted,
                style = MaterialTheme.typography.labelSmall,
            )
            Spacer(Modifier.height(16.dp))
        }

        Button(
            onClick = { onSubmit(rating, kind, text) },
            enabled = !state.feedbackSending && (rating != null || text.isNotBlank()),
            colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            if (state.feedbackSending) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(22.dp))
            else Text(tr("Αποστολή"), fontWeight = FontWeight.Bold)
        }
        TextButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) {
            Text(tr("Άκυρο"), color = FreshMuted)
        }
        Spacer(Modifier.width(1.dp))
    }
}
