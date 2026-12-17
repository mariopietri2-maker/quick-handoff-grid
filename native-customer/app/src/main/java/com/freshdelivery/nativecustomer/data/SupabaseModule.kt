package com.freshdelivery.nativecustomer.data

import android.content.Context
import com.freshdelivery.nativecustomer.BuildConfig
import com.russhwolf.settings.SharedPreferencesSettings
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.auth.SettingsSessionManager
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.functions.Functions
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.realtime.Realtime

/**
 * Single Supabase client. Session is stored in a private SharedPreferences file so
 * process death / background kill does not force the customer to log in again.
 */
object SupabaseModule {
    @Volatile
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
        // Touch client so Auth loads session from disk during Application.onCreate.
        client
    }

    val client: SupabaseClient by lazy {
        val ctx = appContext
            ?: error("SupabaseModule.init(Application) must run before first client use")
        val prefs = ctx.getSharedPreferences("fresh2go_supabase_auth", Context.MODE_PRIVATE)
        val settings = SharedPreferencesSettings(prefs)
        createSupabaseClient(
            supabaseUrl = BuildConfig.SUPABASE_URL,
            supabaseKey = BuildConfig.SUPABASE_ANON_KEY,
        ) {
            install(Auth) {
                alwaysAutoRefresh = true
                autoLoadFromStorage = true
                autoSaveToStorage = true
                sessionManager = SettingsSessionManager(settings)
            }
            install(Postgrest)
            install(Realtime)
            install(Functions)
        }
    }
}
