package com.freshdelivery.nativecustomer

import android.content.Context
import android.content.res.Configuration
import com.freshdelivery.nativecustomer.i18n.L
import com.freshdelivery.nativecustomer.ui.theme.FreshPalette

/** Language and look chosen in the account screen. "auto" follows the phone. */
object AppPrefs {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)

    /** auto | el | en */
    fun language(ctx: Context): String = prefs(ctx).getString("lang", null) ?: "auto"

    /** auto | light | dark */
    fun look(ctx: Context): String = prefs(ctx).getString("look", null) ?: "auto"

    fun setLanguage(ctx: Context, v: String) = prefs(ctx).edit().putString("lang", v).apply()
    fun setLook(ctx: Context, v: String) = prefs(ctx).edit().putString("look", v).apply()

    /** Call before the UI is drawn. */
    fun apply(ctx: Context) {
        L.en = when (language(ctx)) {
            "el" -> false
            "en" -> true
            else -> !java.util.Locale.getDefault().language.equals("el", ignoreCase = true)
        }
        FreshPalette.dark = when (look(ctx)) {
            "light" -> false
            "dark" -> true
            else -> (ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        }
    }
}
