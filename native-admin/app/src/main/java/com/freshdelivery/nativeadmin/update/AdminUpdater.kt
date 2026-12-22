package com.freshdelivery.nativeadmin.update

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.core.content.FileProvider
import io.ktor.client.HttpClient
import io.ktor.client.engine.android.Android
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.statement.bodyAsText
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File

/**
 * Self-update for the sideloaded admin APK. The website build stamps the latest admin version
 * into /native-versions.json (key "adminNative", from src/lib/apk-downloads.ts) and CI uploads the
 * APK to the mobile-apks-v1 GitHub release. On launch the app compares versions and, when a newer
 * one exists, downloads and opens the installer (Android always asks the user to confirm).
 */
private val VERSIONS_URLS = listOf(
    "https://fresh2go.gr/native-versions.json",
    "https://quick-handoff-grid-production.up.railway.app/native-versions.json",
)
private const val APK_FILE_NAME = "fresh2go-admin-update.apk"

@Serializable
private data class FlavorVersion(val version: String = "", val url: String = "")

@Serializable
private data class NativeVersions(val adminNative: FlavorVersion = FlavorVersion())

sealed interface UpdateState {
    data object Idle : UpdateState
    data class Available(val version: String, val url: String) : UpdateState
    data class Downloading(val progress: Float?) : UpdateState
    data object Installing : UpdateState
    data class Failed(val message: String) : UpdateState
}

class AdminUpdater(context: Context) {
    private val appContext = context.applicationContext
    private val client = HttpClient(Android)
    private val json = Json { ignoreUnknownKeys = true }
    private val _state = MutableStateFlow<UpdateState>(UpdateState.Idle)
    val state: StateFlow<UpdateState> = _state.asStateFlow()

    private fun currentVersion(): String = try {
        val pm = appContext.packageManager
        val pi = if (Build.VERSION.SDK_INT >= 33) {
            pm.getPackageInfo(appContext.packageName, PackageManager.PackageInfoFlags.of(0))
        } else {
            @Suppress("DEPRECATION") pm.getPackageInfo(appContext.packageName, 0)
        }
        pi.versionName ?: "0"
    } catch (_: Exception) {
        "0"
    }

    private fun isNewer(remote: String, local: String): Boolean {
        fun parts(v: String) = Regex("\\d+").findAll(v).map { it.value.toLongOrNull() ?: 0L }.toList()
        val r = parts(remote)
        val l = parts(local)
        for (i in 0 until maxOf(r.size, l.size)) {
            val a = r.getOrElse(i) { 0L }
            val b = l.getOrElse(i) { 0L }
            if (a != b) return a > b
        }
        return false
    }

    suspend fun check() {
        val cur = _state.value
        if (cur is UpdateState.Downloading || cur is UpdateState.Installing) return
        var remote: FlavorVersion? = null
        for (url in VERSIONS_URLS) {
            try {
                val body = client.get(url) { parameter("t", System.currentTimeMillis()) }.bodyAsText()
                val parsed = json.decodeFromString(NativeVersions.serializer(), body).adminNative
                if (parsed.version.isNotBlank() && parsed.url.isNotBlank()) {
                    remote = parsed
                    break
                }
            } catch (_: Exception) {
            }
        }
        val r = remote
        _state.value = if (r != null && isNewer(r.version, currentVersion())) {
            UpdateState.Available(r.version, r.url)
        } else {
            UpdateState.Idle
        }
    }

    fun later() {
        _state.value = UpdateState.Idle
    }

    suspend fun downloadAndInstall() {
        val info = _state.value as? UpdateState.Available ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !appContext.packageManager.canRequestPackageInstalls()
        ) {
            appContext.startActivity(
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                    data = Uri.parse("package:${appContext.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                },
            )
            _state.value = UpdateState.Failed("Επίτρεψε την εγκατάσταση από αυτή την εφαρμογή και πάτα ξανά «Ενημέρωση».")
            return
        }
        _state.value = UpdateState.Downloading(null)
        try {
            val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val dest = File(appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), APK_FILE_NAME)
            if (dest.exists()) dest.delete()
            val id = dm.enqueue(
                DownloadManager.Request(Uri.parse(info.url)).apply {
                    setTitle("Fresh2GO Admin ${info.version}")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    setDestinationUri(Uri.fromFile(dest))
                },
            )
            while (true) {
                delay(400)
                var done = false
                dm.query(DownloadManager.Query().setFilterById(id)).use { c ->
                    if (!c.moveToFirst()) return@use
                    val status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                    val total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                    val soFar = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                    if (total > 0) _state.value = UpdateState.Downloading((soFar.toFloat() / total).coerceIn(0f, 1f))
                    when (status) {
                        DownloadManager.STATUS_SUCCESSFUL -> {
                            install(dest)
                            done = true
                        }
                        DownloadManager.STATUS_FAILED -> {
                            _state.value = UpdateState.Failed("Η λήψη απέτυχε. Δοκίμασε ξανά αργότερα.")
                            done = true
                        }
                    }
                }
                if (done) return
            }
        } catch (e: Exception) {
            _state.value = UpdateState.Failed(e.message ?: "Αποτυχία ενημέρωσης")
        }
    }

    private fun install(file: File) {
        _state.value = UpdateState.Installing
        try {
            val uri = FileProvider.getUriForFile(appContext, "${appContext.packageName}.fileprovider", file)
            appContext.startActivity(
                Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                },
            )
        } catch (e: Exception) {
            _state.value = UpdateState.Failed(e.message ?: "Αποτυχία εγκατάστασης")
        }
    }
}
