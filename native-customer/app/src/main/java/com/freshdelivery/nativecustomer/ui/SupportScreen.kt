package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshChip
import com.freshdelivery.nativecustomer.ui.theme.FreshWarnBg
import com.freshdelivery.nativecustomer.ui.theme.FreshSand
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.DirectionsBike
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.Smartphone
import androidx.compose.material.icons.outlined.SupportAgent
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.freshdelivery.nativecustomer.data.LiveChatMessageRow
import com.freshdelivery.nativecustomer.data.OrderUi
import com.freshdelivery.nativecustomer.data.SupportTicketRow
import com.freshdelivery.nativecustomer.data.TicketMessageRow
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshRose
import com.freshdelivery.nativecustomer.ui.theme.FreshRoseSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface

/** Problem the customer picks before live chat (becomes the chat title for support). */
private data class SupportTopic(
    val key: String,
    val label: String,
    val hint: String,
    val color: Color,
    val icon: ImageVector,
)

/** Problems about a specific order. */
private val ORDER_TOPICS get() = listOf(
    SupportTopic("late_delivery", tr("Αργεί"), tr("Η παραγγελία καθυστερεί"), Color(0xFFFFA000), Icons.Outlined.Schedule),
    SupportTopic("missing_items", tr("Λείπει προϊόν"), tr("Κάτι δεν ήρθε"), Color(0xFFF57C00), Icons.Outlined.ShoppingBag),
    SupportTopic("wrong_order", tr("Λάθος προϊόν"), tr("Ήρθε κάτι άλλο"), Color(0xFFE53935), Icons.Outlined.Warning),
    SupportTopic("quality", tr("Πρόβλημα με το φαγητό"), tr("Κρύο, χαλασμένο, χυμένο"), Color(0xFF8E24AA), Icons.Outlined.Warning),
    SupportTopic("refund", tr("Χρέωση ή επιστροφή"), tr("Χρέωση, επιστροφή χρημάτων"), Color(0xFF00897B), Icons.Outlined.CurrencyExchange),
    SupportTopic("cancel_order", tr("Θέλω να ακυρώσω"), tr("Ακύρωση παραγγελίας"), Color(0xFF546E7A), Icons.Outlined.Description),
)

/** General problems (no order). */
private val GENERAL_TOPICS get() = listOf(
    SupportTopic("payment", tr("Πληρωμή ή κάρτα"), tr("Αποθηκευμένη κάρτα, χρέωση"), Color(0xFF00897B), Icons.Outlined.CreditCard),
    SupportTopic("address_issue", tr("Διεύθυνση"), tr("Δεν βρίσκω ή δεν δέχεται τη διεύθυνση"), Color(0xFF3949AB), Icons.Outlined.LocationOn),
    SupportTopic("account", tr("Λογαριασμός"), tr("Σύνδεση, στοιχεία, διαγραφή"), Color(0xFF1E88E5), Icons.Outlined.SupportAgent),
    SupportTopic("app_issue", tr("Πρόβλημα στην εφαρμογή"), tr("Κάτι δεν δουλεύει σωστά"), Color(0xFF546E7A), Icons.Outlined.Smartphone),
    SupportTopic("other", tr("Κάτι άλλο"), tr("Γράψε μας ό,τι χρειάζεσαι"), Color(0xFF757575), Icons.Outlined.Description),
)

private val SUPPORT_TOPICS = ORDER_TOPICS + GENERAL_TOPICS

private fun topicLabel(key: String?): String =
    SUPPORT_TOPICS.firstOrNull { it.key == key }?.label ?: "Γενικό"

private fun topicColor(key: String?): Color =
    SUPPORT_TOPICS.firstOrNull { it.key == key }?.color ?: FreshGreen

private fun topicIcon(key: String?): ImageVector? =
    SUPPORT_TOPICS.firstOrNull { it.key == key }?.icon

private fun ticketStatus(status: String?): Pair<String, Color> = when (status) {
    "resolved" -> tr("Επιλύθηκε") to FreshGreen
    "in_progress" -> tr("Σε εξέλιξη") to Color(0xFFB26A00)
    else -> tr("Ανοιχτό") to FreshRose
}

/** Supabase timestamps are UTC ISO-8601 — render them in the device's local time. */
private fun shortTime(ts: String?): String =
    ts?.takeIf { it.isNotBlank() }?.let {
        runCatching {
            java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm")
                .withZone(java.time.ZoneId.systemDefault())
                .format(java.time.Instant.parse(it))
        }.getOrNull() ?: it.take(16).replace("T", " ")
    } ?: ""

/** Customer support: topic picker → live chat only (no tickets). */
@Composable
fun SupportScreen(
    state: CustomerUiState,
    onBack: () -> Unit,
    onSend: (String) -> Unit,
    onSelectTopic: (String) -> Unit,
    onClearTopic: () -> Unit = {},
    onResumeLive: () -> Unit = {},
    onOpenPastSession: (com.freshdelivery.nativecustomer.data.LiveChatSessionRow) -> Unit = {},
    onShowMyTickets: () -> Unit = {},
    onOpenTicket: (SupportTicketRow) -> Unit = {},
    onSubmitTicket: (String) -> Unit = {},
    onSendTicket: (String) -> Unit = {},
    onSelectOrder: (String?) -> Unit = {},
    snackbar: androidx.compose.material3.SnackbarHostState? = null,
) {
    var draft by remember { mutableStateOf("") }
    var ticketDraft by remember { mutableStateOf("") }

    // Preserve drafts across failed sends; clear once the flow actually moves on.
    LaunchedEffect(state.supportView) {
        if (state.supportView == SupportView.Topics || state.supportView == SupportView.Ticket) {
            ticketDraft = ""
        }
        if (state.supportView == SupportView.Topics) {
            draft = ""
        }
    }
    LaunchedEffect(state.liveChatMessages.size) {
        if (draft.isBlank()) return@LaunchedEffect
        val mine = state.liveChatMessages.any { it.sender_id == state.userId && it.message?.trim() == draft.trim() }
        if (mine) draft = ""
    }
    LaunchedEffect(state.ticketMessages.size) {
        if (state.ticketMessages.isNotEmpty() && ticketDraft.isNotBlank()) {
            val lastSender = state.ticketMessages.lastOrNull()?.sender_id
            if (lastSender == state.userId) ticketDraft = ""
        }
    }

    val view = state.supportView
    val title = when (view) {
        SupportView.Topics -> tr("Υποστήριξη")
        SupportView.Compose -> tr("Νέο αίτημα")
        SupportView.MyTickets -> tr("Οι συνομιλίες μου")
        SupportView.Live -> tr("Ζωντανή Συνομιλία")
        SupportView.Ticket -> "Ticket"
    }
    val subtitle = when (view) {
        SupportView.Live -> tr("Επείγον — σε πραγματικό χρόνο")
        SupportView.Ticket -> tr("Η ομάδα θα απαντήσει γραπτώς")
        SupportView.Compose -> tr("Η ομάδα θα απαντήσει γραπτώς")
        SupportView.MyTickets -> tr("Ιστορικό αιτημάτων")
        SupportView.Topics -> tr("Σου απαντάμε εδώ, με ειδοποίηση")
    }
    // Live chat back → topic picker (Υποστήριξη), not full close
    val headerBack: () -> Unit = when (view) {
        SupportView.Topics -> onBack
        SupportView.Live -> onClearTopic
        else -> onClearTopic
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .imePadding()
            .navigationBarsPadding()
            .statusBarsPadding()
            .padding(horizontal = 16.dp),
    ) {
        if (snackbar != null) {
            androidx.compose.material3.SnackbarHost(snackbar)
        }
        Row(
            Modifier
                .fillMaxWidth()
                .padding(top = 8.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = headerBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = tr("Πίσω"), tint = FreshInk)
            }
            Column(Modifier.weight(1f)) {
                Text(
                    title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier
                            .size(7.dp)
                            .background(FreshGreen, CircleShape),
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = FreshGreenDark,
                    )
                }
            }
            Box(
                Modifier
                    .size(40.dp)
                    .background(FreshGreenSoft, RoundedCornerShape(13.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Outlined.SupportAgent, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(20.dp))
            }
        }

        when (view) {
            SupportView.Topics -> TopicsView(
                orders = state.orders.take(3),
                selectedOrderId = state.supportOrderId,
                onSelectOrder = onSelectOrder,
                activeSession = state.activeLiveSession,
                openTickets = state.tickets.filter {
                    val st = it.status?.lowercase()
                    st == null || st == "open" || st == "pending" || st == "in_progress"
                },
                history = state.liveChatHistory,
                onSelectTopic = onSelectTopic,
                onResumeLive = onResumeLive,
                onOpenPastSession = onOpenPastSession,
                onOpenTicket = onOpenTicket,
            )

            SupportView.Compose -> ComposeView(
                topic = state.ticketTopic,
                description = ticketDraft,
                onDescriptionChange = { ticketDraft = it },
                pending = state.ticketPending,
                error = state.ticketError,
                onBack = onClearTopic,
                onSubmit = { onSubmitTicket(ticketDraft) },
            )

            SupportView.MyTickets -> MyTicketsView(
                tickets = state.tickets,
                loading = state.ticketLoading,
                error = state.ticketError,
                onOpen = onOpenTicket,
            )

            SupportView.Live -> LiveChatView(
                state = state,
                draft = draft,
                onDraftChange = { draft = it },
                onSend = {
                    val msg = draft
                    draft = ""
                    onSend(msg)
                },
                onClearTopic = onClearTopic,
            )

            SupportView.Ticket -> TicketView(
                state = state,
                draft = ticketDraft,
                onDraftChange = { ticketDraft = it },
                onSend = { onSendTicket(ticketDraft) },
            )
        }
    }
}

@Composable
private fun BotFaqSection() {
    val items = listOf(
        tr("Πού είναι η παραγγελία μου;") to tr("Παραγγελίες → πάτα την παραγγελία. Εκεί βλέπεις σε ποιο στάδιο είναι, από την αποδοχή μέχρι την παράδοση."),
        tr("Ποιος φέρνει την παραγγελία;") to tr("Την ετοιμάζει και τη φέρνει το ίδιο το κατάστημα."),
        tr("Μπορώ να ακυρώσω;") to tr("Πριν την αποδεχτεί το κατάστημα, ναι, από τις Παραγγελίες. Μετά, διάλεξε την παραγγελία εδώ και «Θέλω να ακυρώσω»."),
        tr("Πότε επιστρέφονται τα χρήματα;") to tr("Αν ακυρωθεί παραγγελία που πληρώθηκε με κάρτα, η επιστροφή γίνεται αυτόματα και εμφανίζεται σε 5–10 εργάσιμες, ανάλογα με την τράπεζα."),
        tr("Πώς αλλάζω διεύθυνση;") to tr("Αρχική → πάτα τη διεύθυνση πάνω αριστερά."),
    )
    var openIdx by remember { mutableStateOf(-1) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(tr("Συχνές ερωτήσεις"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
        items.forEachIndexed { i, pair ->
            val q = pair.first
            val a = pair.second
            Surface(
                onClick = { openIdx = if (openIdx == i) -1 else i },
                color = FreshSurface,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(12.dp)) {
                    Text(q, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
                    if (openIdx == i) {
                        Spacer(Modifier.height(6.dp))
                        Text(a, style = MaterialTheme.typography.bodySmall, color = FreshMuted)
                    }
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.TopicsView(
    orders: List<OrderUi> = emptyList(),
    selectedOrderId: String? = null,
    onSelectOrder: (String?) -> Unit = {},
    activeSession: com.freshdelivery.nativecustomer.data.LiveChatSessionRow?,
    openTickets: List<SupportTicketRow>,
    history: List<com.freshdelivery.nativecustomer.data.LiveChatSessionRow> = emptyList(),
    onSelectTopic: (String) -> Unit,
    onResumeLive: () -> Unit = {},
    onOpenPastSession: (com.freshdelivery.nativecustomer.data.LiveChatSessionRow) -> Unit = {},
    onOpenTicket: (SupportTicketRow) -> Unit = {},
) {
    fun topicLabel(key: String?): String {
        if (key.isNullOrBlank()) return tr("Συνομιλία")
        return SUPPORT_TOPICS.firstOrNull { it.key == key }?.label
            ?: key.replace('_', ' ').replaceFirstChar { it.uppercase() }
    }
    Column(
        Modifier
            .weight(1f)
            .fillMaxWidth()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Ongoing conversation first: one tap to continue.
        if (activeSession?.id != null && activeSession.status != "closed") {
            Surface(
                onClick = onResumeLive,
                color = FreshWarnBg,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier.size(40.dp).background(Color(0xFFFF8A3D), RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Outlined.SupportAgent, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(tr("Συνέχισε τη συνομιλία"), fontWeight = FontWeight.Bold)
                        Text(topicLabel(activeSession.topic), style = MaterialTheme.typography.bodySmall, color = FreshMuted)
                    }
                    Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = null, tint = FreshGreen)
                }
            }
        }
        openTickets.take(3).forEach { ticket ->
            Surface(
                onClick = { onOpenTicket(ticket) },
                color = FreshSurface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Description, contentDescription = null, tint = FreshMuted)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(topicLabel(ticket.category), fontWeight = FontWeight.Bold)
                        Text(ticket.description?.take(60) ?: "", style = MaterialTheme.typography.bodySmall, color = FreshMuted, maxLines = 1)
                    }
                    Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = null, tint = FreshMuted)
                }
            }
        }

        // 1) Pick the order (most problems are about one)
        if (orders.isNotEmpty()) {
            Spacer(Modifier.height(4.dp))
            Text(tr("Βοήθεια με παραγγελία"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(tr("Διάλεξε την παραγγελία και μετά τι συνέβη."), style = MaterialTheme.typography.bodySmall, color = FreshMuted)
            orders.forEach { ou ->
                val sel = ou.order.id == selectedOrderId
                Surface(
                    onClick = { onSelectOrder(if (sel) null else ou.order.id) },
                    color = if (sel) FreshGreenSoft else FreshSurface,
                    shape = RoundedCornerShape(16.dp),
                    border = androidx.compose.foundation.BorderStroke(if (sel) 2.dp else 1.dp, if (sel) FreshGreen else FreshSand),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(ou.storeName?.trim() ?: tr("Παραγγελία"), fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            val meta = listOfNotNull(
                                ou.order.store_order_number?.let { "#%04d".format(it) },
                                shortTime(ou.order.created_at).takeIf { it.isNotBlank() },
                                "€%.2f".format((ou.order.total_amount ?: 0.0) + (ou.order.delivery_fee ?: 0.0) + (ou.order.tip_amount ?: 0.0)),
                            ).joinToString(" · ")
                            Text(meta, style = MaterialTheme.typography.bodySmall, color = FreshMuted)
                        }
                        StatusPill(ou.order.status)
                    }
                }
            }
            val selected = orders.firstOrNull { it.order.id == selectedOrderId }
            if (selected != null) {
                val st = selected.order.status
                val active = st !in setOf("delivered", "cancelled", "canceled", "refunded", "rejected")
                val topics = ORDER_TOPICS.filter { t ->
                    when (t.key) {
                        "late_delivery", "cancel_order" -> active
                        "missing_items", "wrong_order", "quality" -> st == "delivered"
                        else -> true
                    }
                }
                Spacer(Modifier.height(2.dp))
                Text(tr("Τι συνέβη;"), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                topics.forEach { topic -> TopicRow(topic) { onSelectTopic(topic.key) } }
            }
        }

        // 2) Anything else
        Spacer(Modifier.height(6.dp))
        Text(
            if (orders.isNotEmpty()) tr("Άλλο θέμα") else tr("Πώς μπορούμε να βοηθήσουμε;"),
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
        )
        GENERAL_TOPICS.forEach { topic ->
            TopicRow(topic) {
                onSelectOrder(null)
                onSelectTopic(topic.key)
            }
        }
        Spacer(Modifier.height(12.dp))
        BotFaqSection()
        Spacer(Modifier.height(12.dp))
    }
        // Compact history — collapsed by default so topics stay primary
        val past = history.filter { it.status == "closed" && it.id != null }
        var showHistory by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
        if (past.isNotEmpty()) {
            Surface(
                onClick = { showHistory = !showHistory },
                color = FreshChip,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Outlined.Schedule, contentDescription = null, tint = FreshMuted, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(10.dp))
                    Text(
                        tr("Προηγούμενες συνομιλίες"),
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        past.size.toString(),
                        style = MaterialTheme.typography.labelMedium,
                        color = FreshMuted,
                        fontWeight = FontWeight.Bold,
                    )
                    Spacer(Modifier.width(4.dp))
                    Icon(
                        if (showHistory) Icons.AutoMirrored.Outlined.ArrowForward else Icons.AutoMirrored.Outlined.ArrowForward,
                        contentDescription = null,
                        tint = FreshMuted,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
            if (showHistory) {
                past.take(5).forEach { session ->
                    val whenLabel = session.closed_at?.take(10)?.replace("-", "/") ?: session.created_at?.take(10)?.replace("-", "/") ?: ""
                    Surface(
                        onClick = { onOpenPastSession(session) },
                        color = FreshSurface,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFEEEEEE)),
                    ) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(topicLabel(session.topic), fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyMedium)
                                if (whenLabel.isNotBlank()) {
                                    Text(whenLabel, style = MaterialTheme.typography.labelSmall, color = FreshMuted)
                                }
                            }
                            Text(tr("Δες"), style = MaterialTheme.typography.labelSmall, color = Color(0xFFEA580C), fontWeight = FontWeight.Bold)
                        }
                    }
                }
                if (past.size > 5) {
                    Text(
                        tr("Δείχνουμε τις 5 πιο πρόσφατες"),
                        style = MaterialTheme.typography.labelSmall,
                        color = FreshMuted,
                        modifier = Modifier.padding(start = 4.dp),
                    )
                }
            }
            Spacer(Modifier.height(4.dp))
        }


}

@Composable
private fun TopicRow(topic: SupportTopic, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        color = FreshSurface,
        shape = RoundedCornerShape(16.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, FreshSand),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(38.dp).background(topic.color.copy(alpha = 0.14f), RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(topic.icon, contentDescription = null, tint = topic.color, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(topic.label, fontWeight = FontWeight.Bold)
                Text(topic.hint, style = MaterialTheme.typography.bodySmall, color = FreshMuted)
            }
            Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = null, tint = FreshMuted, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun ColumnScope.ComposeView(
    topic: String?,
    description: String,
    onDescriptionChange: (String) -> Unit,
    pending: Boolean,
    error: String?,
    onBack: () -> Unit,
    onSubmit: () -> Unit,
) {
    Surface(
        color = FreshGreenSoft,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(28.dp)
                    .background(topicColor(topic), RoundedCornerShape(9.dp)),
                contentAlignment = Alignment.Center,
            ) {
                topicIcon(topic)?.let {
                    Icon(it, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                }
            }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(tr("Θέμα"), fontSize = 10.sp, color = FreshMuted)
                Text(topicLabel(topic), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = onBack) {
                Text(tr("Αλλαγή"), color = FreshGreen, fontSize = 12.sp)
            }
        }
    }

    if (!error.isNullOrBlank()) {
        Text(
            error,
            color = FreshRose,
            fontSize = 12.sp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
        )
    }

    Spacer(Modifier.height(10.dp))
    Text(
        tr("Περιέγραψε το πρόβλημα"),
        style = MaterialTheme.typography.titleSmall,
        fontWeight = FontWeight.Bold,
    )
    Spacer(Modifier.height(8.dp))
    OutlinedTextField(
        value = description,
        onValueChange = onDescriptionChange,
        placeholder = { Text(tr("Περιέγραψε αναλυτικά — παραγγελία, ώρα, ό,τι βοηθάει…")) },
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        minLines = 5,
        maxLines = 8,
        enabled = !pending,
    )
    Spacer(Modifier.height(14.dp))
    Surface(
        onClick = onSubmit,
        enabled = description.isNotBlank() && !pending,
        color = FreshGreen,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Box(Modifier.padding(vertical = 14.dp), contentAlignment = Alignment.Center) {
            Text(
                if (pending) tr("Αποστολή…") else tr("Αποστολή αιτήματος"),
                color = Color.White,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

@Composable
private fun ColumnScope.MyTicketsView(
    tickets: List<SupportTicketRow>,
    loading: Boolean,
    error: String?,
    onOpen: (SupportTicketRow) -> Unit,
) {
    if (loading && tickets.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(color = FreshGreen)
        }
        return
    }
    if (tickets.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(
                tr("Δεν έχετε υποβάλει αιτήματα ακόμα."),
                color = FreshMuted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        tickets.forEach { t ->
            val (statusLabel, statusColor) = ticketStatus(t.status)
            Surface(
                onClick = { onOpen(t) },
                color = FreshSurface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(topicLabel(t.category), fontWeight = FontWeight.Bold)
                            Spacer(Modifier.weight(1f))
                            Surface(color = statusColor.copy(alpha = 0.15f), shape = RoundedCornerShape(8.dp)) {
                                Text(
                                    statusLabel,
                                    color = statusColor,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                )
                            }
                        }
                        t.description?.takeIf { it.isNotBlank() }?.let {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                it,
                                style = MaterialTheme.typography.bodySmall,
                                color = FreshMuted,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Spacer(Modifier.height(3.dp))
                        Text(shortTime(t.created_at), fontSize = 11.sp, color = FreshMuted)
                    }
                    Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = null, tint = FreshGreen)
                }
            }
        }
        if (!error.isNullOrBlank()) {
            Text(error, color = FreshRose, fontSize = 12.sp, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun ColumnScope.LiveChatView(
    state: CustomerUiState,
    draft: String,
    onDraftChange: (String) -> Unit,
    onSend: () -> Unit,
    onClearTopic: () -> Unit,
) {
    val topic = state.liveChatTopic
    Surface(
        color = FreshGreenSoft,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(28.dp)
                    .background(topicColor(topic), RoundedCornerShape(9.dp)),
                contentAlignment = Alignment.Center,
            ) {
                topicIcon(topic)?.let {
                    Icon(it, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                }
            }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(tr("Θέμα"), fontSize = 10.sp, color = FreshMuted)
                Text(topicLabel(topic), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = onClearTopic) {
                Text(
                    if (state.liveChatClosed) tr("Νέο αίτημα") else tr("Αλλαγή"),
                    color = FreshGreen,
                    fontSize = 12.sp,
                )
            }
        }
    }

    if (!state.liveChatError.isNullOrBlank()) {
        Text(
            state.liveChatError!!,
            color = FreshRose,
            fontSize = 12.sp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
        )
    }

    Spacer(Modifier.height(8.dp))

    ThreadBox(
        loading = state.liveChatLoading,
        emptyText = if (state.liveChatClosed) tr("Η υποστήριξη έκλεισε τη συνομιλία.") else tr("Συνδέθηκες με την ομάδα. Στείλε το πρώτο μήνυμα."),
        showEmpty = state.liveChatMessages.isEmpty(),
    ) {
        state.liveChatMessages.forEach { m ->
            ChatBubble(m, mine = m.sender_role == "customer")
        }
    }

    if (state.liveChatClosed) {
        Surface(
            color = FreshRoseSoft,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
        ) {
            Column(Modifier.padding(horizontal = 12.dp, vertical = 12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Warning, contentDescription = null, tint = FreshRose, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        tr("Η συνομιλία έκλεισε από την υποστήριξη."),
                        style = MaterialTheme.typography.bodySmall,
                        color = FreshRose,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = onClearTopic,
                    colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(tr("Ξεκίνα νέα συνομιλία"), color = Color.White, fontWeight = FontWeight.Bold)
                }
            }
        }
    }

    SendBar(
        value = draft,
        onValueChange = onDraftChange,
        onSend = onSend,
        enabled = !state.liveChatClosed,
        placeholder = if (state.liveChatClosed) tr("Συνομιλία κλειστή") else tr("Γράψε ένα μήνυμα…"),
    )
}

@Composable
private fun ColumnScope.TicketView(
    state: CustomerUiState,
    draft: String,
    onDraftChange: (String) -> Unit,
    onSend: () -> Unit,
) {
    val ticket = state.activeTicket
    if (ticket == null) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(tr("Καμία ενεργή συνομιλία."), color = FreshMuted, fontSize = 13.sp)
        }
        return
    }
    val (statusLabel, statusColor) = ticketStatus(ticket.status)
    Surface(
        color = FreshGreenSoft,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(28.dp)
                    .background(topicColor(ticket.category), RoundedCornerShape(9.dp)),
                contentAlignment = Alignment.Center,
            ) {
                topicIcon(ticket.category)?.let {
                    Icon(it, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                }
            }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text("Ticket #${ticket.id.take(8)}", fontSize = 10.sp, color = FreshMuted)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(topicLabel(ticket.category), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.width(8.dp))
                    Surface(color = statusColor.copy(alpha = 0.15f), shape = RoundedCornerShape(8.dp)) {
                        Text(
                            statusLabel,
                            color = statusColor,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                    }
                }
            }
        }
    }

    if (!state.ticketError.isNullOrBlank()) {
        Text(
            state.ticketError!!,
            color = FreshRose,
            fontSize = 12.sp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
        )
    }

    Spacer(Modifier.height(8.dp))

    ThreadBox(
        loading = state.ticketLoading,
        emptyText = tr("Αίτημα σε αναμονή. Η ομάδα θα απαντήσει εδώ."),
        showEmpty = state.ticketMessages.isEmpty(),
    ) {
        state.ticketMessages.forEach { m ->
            TicketBubble(m, mine = m.sender_id == state.userId)
        }
    }

    SendBar(
        value = draft,
        onValueChange = onDraftChange,
        onSend = onSend,
        enabled = true,
        placeholder = tr("Γράψε ένα μήνυμα…"),
    )
}

@Composable
private fun SendBar(
    value: String,
    onValueChange: (String) -> Unit,
    onSend: () -> Unit,
    enabled: Boolean,
    placeholder: String,
) {
    var sending by remember { mutableStateOf(false) }
    LaunchedEffect(value) { if (value.isBlank()) sending = false }
    Row(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = { Text(placeholder) },
            enabled = enabled,
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(16.dp),
            maxLines = 4,
        )
        Spacer(Modifier.width(8.dp))
        IconButton(
            onClick = {
                if (sending) return@IconButton
                sending = true
                onSend()
            },
            enabled = enabled && value.isNotBlank() && !sending,
        ) {
            Box(
                Modifier
                    .size(44.dp)
                    .background(FreshGreen, RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    Icons.AutoMirrored.Outlined.Send,
                    contentDescription = tr("Αποστολή"),
                    tint = Color.White,
                    modifier = Modifier.size(20.dp),
                )
            }
        }
    }
}

@Composable
private fun ColumnScope.ThreadBox(
    loading: Boolean,
    emptyText: String,
    showEmpty: Boolean,
    content: @Composable () -> Unit,
) {
    Box(
        Modifier
            .fillMaxWidth()
            .weight(1f)
            .background(FreshSurface, RoundedCornerShape(22.dp))
            .padding(vertical = 12.dp),
    ) {
        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = FreshGreen)
            }
        } else {
            Column(
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                content()
                if (showEmpty && emptyText.isNotBlank()) {
                    Text(
                        emptyText,
                        textAlign = TextAlign.Center,
                        color = FreshMuted,
                        fontSize = 13.sp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 16.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun ChatBubble(message: LiveChatMessageRow, mine: Boolean) =
    Bubble(message.message?.takeIf { it.isNotBlank() } ?: "—", mine, message.sender_role, message.created_at)

@Composable
private fun TicketBubble(message: TicketMessageRow, mine: Boolean) =
    Bubble(message.message?.takeIf { it.isNotBlank() } ?: "—", mine, message.sender_role, message.created_at)

@Composable
private fun Bubble(text: String, mine: Boolean, role: String?, createdAt: String?) {
    val bubbleColor = if (mine) FreshGreen else FreshGreenSoft
    val textColor = if (mine) Color.White else FreshInk
    Column(
        Modifier.fillMaxWidth(),
        horizontalAlignment = if (mine) Alignment.End else Alignment.Start,
    ) {
        if (!mine) {
            Text(
                agentName(role),
                fontSize = 11.sp,
                color = FreshMuted,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 2.dp, bottom = 2.dp),
            )
        }
        Column(
            Modifier
                .background(bubbleColor, RoundedCornerShape(16.dp))
                .padding(horizontal = 12.dp, vertical = 9.dp),
        ) {
            Text(text, color = textColor, fontSize = 14.sp, lineHeight = 19.sp)
            createdAt?.takeIf { it.isNotBlank() }?.let {
                Spacer(Modifier.height(3.dp))
                Text(
                    shortTime(createdAt),
                    fontSize = 10.sp,
                    color = if (mine) Color.White.copy(alpha = 0.75f) else FreshMuted,
                )
            }
        }
    }
}

private fun agentName(role: String?): String = when (role) {
    "admin" -> "Admin"
    "support" -> tr("Υποστήριξη")
    else -> tr("Εκπρόσωπος")
}
