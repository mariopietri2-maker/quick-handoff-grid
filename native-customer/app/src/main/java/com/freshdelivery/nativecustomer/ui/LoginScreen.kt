package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import com.freshdelivery.nativecustomer.ui.theme.FreshChip
import com.freshdelivery.nativecustomer.BuildConfig

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.freshdelivery.nativecustomer.data.CustomerPreferences
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshRose
import com.freshdelivery.nativecustomer.ui.theme.FreshViolet

private val LoginGradient = Brush.linearGradient(listOf(Color(0xFFF4A125), Color(0xFFFF8A3D), Color(0xFFC2410C)))
private val LoginBrandGradient = LoginGradient

@Composable
fun LoginScreen(
    busy: Boolean,
    error: String?,
    info: String? = null,
    signupMode: Boolean = false,
    onToggleSignup: (Boolean) -> Unit = {},
    onLogin: (String, String) -> Unit,
    onSignUp: (String, String, String, String, String) -> Unit = { _, _, _, _, _ -> },
    onGoogleSignIn: () -> Unit = {},
    onRequestReset: (String, (String?, String?) -> Unit) -> Unit = { _, cb -> cb(null, tr("Μη διαθέσιμο")) },
    onConfirmReset: (String, String, String, (String?) -> Unit) -> Unit = { _, _, _, cb -> cb(tr("Μη διαθέσιμο")) },
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var fullName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var friendCode by remember { mutableStateOf("") }
    var acceptTerms by remember { mutableStateOf(false) }
    var acceptPrivacy by remember { mutableStateOf(false) }
    var rememberMe by remember { mutableStateOf(true) }
    var showPassword by remember { mutableStateOf(false) }
    var showForgot by remember { mutableStateOf(false) }
    var forgotStep by remember { mutableStateOf(0) }
    var resetEmail by remember { mutableStateOf("") }
    var resetOtp by remember { mutableStateOf("") }
    var resetPass by remember { mutableStateOf("") }
    var resetBusy by remember { mutableStateOf(false) }
    var resetMsg by remember { mutableStateOf<String?>(null) }
    val context = LocalContext.current

    if (showForgot) {
        AlertDialog(
            onDismissRequest = { if (!resetBusy) showForgot = false },
            title = { Text(if (forgotStep == 0) "Επαναφορά κωδικού" else "Νέος κωδικός") },
            text = {
                Column {
                    if (forgotStep == 0) {
                        OutlinedTextField(
                            value = resetEmail,
                            onValueChange = { resetEmail = it },
                            label = { Text("Email") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    } else {
                        Text(trf("Στείλαμε 6ψήφιο κωδικό στο %s", resetEmail), style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = resetOtp,
                            onValueChange = { resetOtp = it.filter { ch -> ch.isDigit() }.take(6) },
                            label = { Text(tr("Κωδικός")) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = resetPass,
                            onValueChange = { resetPass = it },
                            label = { Text(tr("Νέος κωδικός")) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    resetMsg?.let {
                        Spacer(Modifier.height(8.dp))
                        Text(it, color = FreshRose, style = MaterialTheme.typography.bodySmall)
                    }
                }
            },
            confirmButton = {
                TextButton(
                    enabled = !resetBusy,
                    onClick = {
                        resetMsg = null
                        if (forgotStep == 0) {
                            val em = resetEmail.trim().lowercase()
                            if (!em.contains("@")) { resetMsg = "Συμπλήρωσε email"; return@TextButton }
                            resetBusy = true
                            onRequestReset(em) { msg, err ->
                                resetBusy = false
                                if (err != null) resetMsg = err
                                else { forgotStep = 1; resetMsg = msg }
                            }
                        } else {
                            if (resetOtp.length != 6) { resetMsg = "Βάλε τον 6ψήφιο κωδικό"; return@TextButton }
                            if (resetPass.length < 6) { resetMsg = tr("Ο κωδικός χρειάζεται 6+ χαρακτήρες"); return@TextButton }
                            resetBusy = true
                            onConfirmReset(resetEmail.trim().lowercase(), resetOtp, resetPass) { err ->
                                resetBusy = false
                                if (err != null) resetMsg = err
                                else showForgot = false
                            }
                        }
                    },
                ) { Text(if (resetBusy) "..." else if (forgotStep == 0) "Αποστολή" else "Αλλαγή") }
            },
            dismissButton = {
                TextButton(onClick = { showForgot = false; forgotStep = 0; resetMsg = null }) { Text(tr("Άκυρο")) }
            },
        )
    }
    val prefs = remember { CustomerPreferences(context) }
    LaunchedEffect(Unit) {
        rememberMe = prefs.rememberMe
        if (rememberMe) {
            email = prefs.savedEmail
            password = prefs.savedPassword
        }
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = FreshInk,
        unfocusedTextColor = FreshInk,
        disabledTextColor = FreshMuted,
        focusedContainerColor = FreshSurface,
        unfocusedContainerColor = FreshSurface,
        disabledContainerColor = FreshChip,
        cursorColor = FreshGreen,
        focusedBorderColor = FreshGreen,
        unfocusedBorderColor = Color(0xFFD6D3D1),
        focusedLabelColor = FreshGreenDark,
        unfocusedLabelColor = Color(0xFF57534E),
        focusedPlaceholderColor = Color(0xFFA8A29E),
        unfocusedPlaceholderColor = Color(0xFFA8A29E),
        focusedLeadingIconColor = FreshGreen,
        unfocusedLeadingIconColor = FreshMuted,
        focusedTrailingIconColor = FreshInk,
        unfocusedTrailingIconColor = FreshMuted,
    )
    Box(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()) // small phones, big letters, open keyboard
            .padding(horizontal = 24.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val logo = if (signupMode) 56.dp else 88.dp
        Box(
            Modifier
                .launchLogoTarget()
                .size(logo)
                .shadow(18.dp, RoundedCornerShape(logo / 4))
                .clip(RoundedCornerShape(logo / 4)),
            contentAlignment = Alignment.Center,
        ) {
            Fresh2GoBagMark(size = logo)
        }
        Spacer(Modifier.height(18.dp))
        Text(
            "Fresh2GO",
            style = MaterialTheme.typography.displaySmall,
            color = FreshInk,
            fontWeight = FontWeight.Bold,
        )
        Text(
            if (signupMode) tr("Δημιούργησε λογαριασμό Fresh2GO") else tr("Fresh2GO — Γρήγορη παράδοση"),
            color = FreshMuted,
            style = MaterialTheme.typography.bodyMedium,
        )
        Spacer(Modifier.height(28.dp))
        if (signupMode) {
            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it },
                label = { Text(tr("Ονοματεπώνυμο *")) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = fieldColors,
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it },
                label = { Text(tr("Κινητό *")) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = fieldColors,
            )
            Spacer(Modifier.height(12.dp))
        }
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = fieldColors,
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text(tr("Κωδικός")) },
            singleLine = true,
            trailingIcon = {
                IconButton(onClick = { showPassword = !showPassword }) {
                    Icon(
                        if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                        contentDescription = if (showPassword) "Hide" else "Show",
                    )
                }
            },
            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = fieldColors,
        )
        Spacer(Modifier.height(8.dp))
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = rememberMe,
                    onCheckedChange = { rememberMe = it },
                    colors = CheckboxDefaults.colors(
                        checkedColor = FreshGreen,
                        checkmarkColor = Color.White,
                    ),
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    tr("Να με θυμάσαι"),
                    color = FreshInk,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            TextButton(onClick = { showForgot = true }) {
                Text(tr("Ξέχασες τον κωδικό;"), color = FreshGreenDark, style = MaterialTheme.typography.labelLarge)
            }
        }
        if (!error.isNullOrBlank()) {
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(FreshGreenSoft)
                    .padding(12.dp),
            ) {
                Text(error, color = FreshRose, style = MaterialTheme.typography.bodySmall)
            }
        }
        if (!info.isNullOrBlank()) {
            Spacer(Modifier.height(12.dp))
            Text(info, color = FreshGreenDark, style = MaterialTheme.typography.bodySmall)
        }
        
        if (signupMode) {
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = friendCode,
                onValueChange = { v -> friendCode = v.uppercase().filter { it.isLetterOrDigit() }.take(16) },
                label = { Text(tr("Κωδικός φίλου (προαιρετικό)")) },
                supportingText = { Text(tr("Σε κάλεσε φίλος; Παίρνεις €3 στην πρώτη σου παραγγελία από €10.")) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = fieldColors,
            )
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Checkbox(checked = acceptTerms, onCheckedChange = { acceptTerms = it }, colors = CheckboxDefaults.colors(checkedColor = FreshGreen, checkmarkColor = Color.White))
                Text(text = tr("Αποδέχομαι τους "), color = FreshInk, style = MaterialTheme.typography.bodySmall)
                Text(text = tr("Όρους Χρήσης"), color = FreshGreenDark, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://fresh2go.gr/legal/terms"))) })
            }
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Checkbox(checked = acceptPrivacy, onCheckedChange = { acceptPrivacy = it }, colors = CheckboxDefaults.colors(checkedColor = FreshGreen, checkmarkColor = Color.White))
                Text(text = tr("Αποδέχομαι την "), color = FreshInk, style = MaterialTheme.typography.bodySmall)
                Text(text = tr("Πολιτική Απορρήτου"), color = FreshGreenDark, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://fresh2go.gr/legal/privacy"))) })
            }
        }

        // Google Sign-In disabled for soft launch (email/password only)
        // Re-enable when GOOGLE_WEB_CLIENT_ID is configured in the release build.
        Button(
            onClick = {
                prefs.rememberMe = rememberMe
                if (rememberMe) {
                    prefs.savedEmail = email.trim()
                    prefs.savedPassword = password
                } else {
                    prefs.savedEmail = ""
                    prefs.savedPassword = ""
                }
                if (signupMode) {
                    if (fullName.trim().length < 2) return@Button
                    val digits = phone.filter { it.isDigit() }
                    if (digits.length < 10) return@Button
                    if (!acceptTerms || !acceptPrivacy) return@Button
                    onSignUp(email, password, fullName.trim(), phone.trim(), friendCode.trim())
                } else onLogin(email, password)
            },
            enabled = !busy && email.isNotBlank() && password.length >= 6 &&
                (!signupMode || (fullName.isNotBlank() && phone.filter { it.isDigit() }.length >= 10 && acceptTerms && acceptPrivacy)),
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp)
                .shadow(12.dp, RoundedCornerShape(28.dp)),
            shape = RoundedCornerShape(28.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = FreshGreen,
                contentColor = Color.White,
            ),
        ) {
            if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(22.dp))
            else Text(
                if (signupMode) tr("Δημιουργία λογαριασμού") else tr("Σύνδεση"),
                fontWeight = FontWeight.Bold,
            )
        }
        TextButton(onClick = { onToggleSignup(!signupMode) }) {
            Text(
                if (signupMode) tr("Έχεις λογαριασμό; Σύνδεση")
                else tr("Νέος χρήστης; Δημιουργία λογαριασμού"),
                color = FreshGreenDark,
                fontWeight = FontWeight.SemiBold,
            )
        }
        Text(
            text = "v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
            color = FreshMuted,
            style = MaterialTheme.typography.labelSmall,
            modifier = Modifier.padding(top = 8.dp, bottom = 16.dp),
        )
    }
    }
}
