import java.util.Properties

plugins {
    id("com.android.application")
}

android {
    namespace = "com.ivan.ipsreceive"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.ivan.ipsreceive"
        minSdk = 24
        targetSdk = 37
        versionCode = 2
        versionName = "1.0.1"
    }

    // Created by android/build-app.sh; both the APK and the AAB are signed with it.
    // The password is never committed: it comes from keystore/keystore.properties
    // (written by build-app.sh, gitignored) or from ANDROID_KEYSTORE_PASSWORD.
    val keystorePropertiesFile = rootProject.file("keystore/keystore.properties")
    val keystoreProperties = Properties().apply {
        if (keystorePropertiesFile.exists()) {
            keystorePropertiesFile.inputStream().use { load(it) }
        }
    }
    val keystorePassword: String? =
        keystoreProperties.getProperty("storePassword")
            ?: System.getenv("ANDROID_KEYSTORE_PASSWORD")

    signingConfigs {
        create("release") {
            storeFile = rootProject.file("keystore/release.keystore")
            storePassword = keystorePassword
            keyAlias = keystoreProperties.getProperty("keyAlias") ?: "ipsqr"
            keyPassword = keystoreProperties.getProperty("keyPassword") ?: keystorePassword
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            if (keystorePassword == null) {
                logger.warn(
                    "No keystore password: set android/keystore/keystore.properties " +
                        "or ANDROID_KEYSTORE_PASSWORD to sign the release build."
                )
            }
            signingConfig = if (keystorePassword == null) null else signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // aapt2 ignores asset directories starting with "_" by default, which would
    // silently drop the Expo web bundle (assets/www/_expo). Keep everything.
    androidResources {
        ignoreAssetsPattern =
            "!.svn:!.git:!.ds_store:!*.scc:.*:!CVS:!thumbs.db:!picasa.ini:!*~"
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
}
