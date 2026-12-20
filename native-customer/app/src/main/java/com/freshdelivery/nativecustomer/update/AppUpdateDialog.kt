package com.freshdelivery.nativecustomer.update

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** Self-update prompt for sideloaded builds. Hidden unless an update is active. */
@Composable
fun AppUpdateDialog(
    state: UpdateUiState,
    onDownload: () -> Unit,
    onOpenPlayStore: () -> Unit = {},
    onDismiss: () -> Unit,
    playStoreOnly: Boolean = true,
) {
    when (state) {
        is UpdateUiState.Available,
        is UpdateUiState.Downloading,
        is UpdateUiState.Failed,
        is UpdateUiState.Installing,
        -> Unit
        else -> return
    }
    val forced = (state as? UpdateUiState.Available)?.info?.forced == true
    val canDismiss = !forced && (state is UpdateUiState.Available || state is UpdateUiState.Failed)
    AlertDialog(
        onDismissRequest = { if (canDismiss) onDismiss() },
        title = { Text(if (forced) tr("Απαιτείται ενημέρωση") else tr("Διαθέσιμη νέα έκδοση")) },
        text = {
            Column {
                when (state) {
                    is UpdateUiState.Available ->
                        Text(if (state.info.forced)
                            tr("Η έκδοσή σου είναι πολύ παλιά. Ενημέρωσε την εφαρμογή για να συνεχίσεις.")
                        else
                            trf("Η έκδοση %s είναι έτοιμη για λήψη.", state.info.version))
                    is UpdateUiState.Downloading -> {
                        Text(tr("Λήψη νέας έκδοσης…"))
                        Spacer(modifier = Modifier.height(12.dp))
                        val progress = state.progress
                        if (progress != null) {
                            LinearProgressIndicator(progress = { progress })
                        } else {
                            LinearProgressIndicator()
                        }
                    }
                    is UpdateUiState.Failed -> Text(trf("Αποτυχία: %s", state.message))
                    else -> Text(tr("Άνοιγμα εγκατάστασης…"))
                }
            }
        },
        confirmButton = {
            if (state is UpdateUiState.Available || state is UpdateUiState.Failed) {
                if (playStoreOnly) { TextButton(onClick = onOpenPlayStore) { Text(tr("Ενημέρωση στο Play Store")) } } else { TextButton(onClick = onDownload) { Text(tr("Λήψη & εγκατάσταση")) } }
            }
        },
        dismissButton = {
            if (canDismiss) {
                TextButton(onClick = onDismiss) { Text(tr("Αργότερα")) }
            }
        },
    )
}
