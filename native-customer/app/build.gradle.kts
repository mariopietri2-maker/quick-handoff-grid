plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
    id("com.google.gms.google-services")
}

import java.util.Properties
import java.io.FileInputStream

android {
    namespace = "com.freshdelivery.nativecustomer"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.freshdelivery.customer"
        minSdk = 26
        targetSdk = 36
        versionCode = 7258800
        versionName = "1.0.130"

        val googleWebClientId = (project.findProperty("GOOGLE_WEB_CLIENT_ID") as String?)
            ?: System.getenv("GOOGLE_WEB_CLIENT_ID")
            ?: ""
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"$googleWebClientId\"")
        buildConfigField(
            "String",
            "SUPABASE_URL",
            "\"https://ojkesspghyqmjmupybva.supabase.co\"",
        )
        buildConfigField(
            "String",
            "SUPABASE_ANON_KEY",
            "\"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qa2Vzc3BnaHlxbWptdXB5YnZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ1MzgwMzMsImV4cCI6MjEwMDExNDAzM30.aynpavzUkC4ZJqKp5lBvDMtFE1xoyAABe0kXjNaDCWk\"",
        )
        buildConfigField(
            "String",
            "MAPBOX_TOKEN",
            "\"pk.eyJ1IjoibWVtMHIxYWwiLCJhIjoiY21udGJ2N3J3MDF5dTJvcjNkbHh4MWZmNCJ9.lOSU67WPyDi8Fzjg7BQuXg\"",
        )
        buildConfigField("boolean", "PLAY_STORE_BUILD", "false")
    }

    signingConfigs {
        getByName("debug") {
            storeFile = rootProject.file("../mobile-signing/fresh2go-debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        create("release") {
            val envStore = System.getenv("PLAY_KEYSTORE_FILE")
            val envAlias = System.getenv("PLAY_KEY_ALIAS")
            val envStorePass = System.getenv("PLAY_STORE_PASSWORD")
            val envKeyPass = System.getenv("PLAY_KEY_PASSWORD")
            if (!envStore.isNullOrBlank() && !envAlias.isNullOrBlank()) {
                storeFile = file(envStore)
                storePassword = envStorePass ?: ""
                keyAlias = envAlias
                keyPassword = envKeyPass ?: envStorePass ?: ""
            } else {
                val propsFile = rootProject.file("../mobile-signing/key.properties")
                if (propsFile.exists()) {
                    val p = Properties().apply { load(FileInputStream(propsFile)) }
                    val path = p.getProperty("customerStoreFile") ?: p.getProperty("storeFile")
                    if (path != null) {
                        storeFile = rootProject.file("../mobile-signing/${path.substringAfterLast('/')}")
                        if (storeFile == null || !storeFile!!.exists()) {
                            storeFile = rootProject.file(path)
                        }
                        storePassword = p.getProperty("storePassword") ?: ""
                        keyAlias = p.getProperty("customerKeyAlias") ?: p.getProperty("keyAlias") ?: "fresh2go-customer"
                        keyPassword = p.getProperty("keyPassword") ?: storePassword
                    }
                }
            }
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("debug")
            buildConfigField("boolean", "PLAY_STORE_BUILD", "false")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            isDebuggable = false
            // Ship native debug symbols inside the AAB so Play Console can
            // read native crashes/ANRs (clears the "native code without
            // debug symbols" warning on upload).
            ndk { debugSymbolLevel = "SYMBOL_TABLE" }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            val rel = signingConfigs.getByName("release")
            if (rel.storeFile != null && rel.storeFile!!.exists()) {
                signingConfig = rel
            }
            buildConfigField("boolean", "PLAY_STORE_BUILD", "true")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging {
        resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")

    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    debugImplementation("androidx.compose.ui:ui-tooling")

    val supabase = "3.0.3"
    implementation(platform("io.github.jan-tennert.supabase:bom:$supabase"))
    implementation("io.github.jan-tennert.supabase:auth-kt")
    implementation("io.github.jan-tennert.supabase:postgrest-kt")
    implementation("io.github.jan-tennert.supabase:realtime-kt")
    implementation("io.github.jan-tennert.supabase:functions-kt")
    implementation("com.russhwolf:multiplatform-settings-no-arg:1.2.0")

    implementation("io.ktor:ktor-client-android:3.0.3")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")

    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("com.stripe:stripe-android:21.6.0")
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")

    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("com.airbnb.android:lottie-compose:6.6.2") // moving offer cards

    testImplementation("junit:junit:4.13.2")
}
