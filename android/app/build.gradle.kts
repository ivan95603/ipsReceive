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
        versionCode = 1
        versionName = "1.0.0"
    }

    // Created by android/build-app.sh; both the APK and the AAB are signed with it.
    signingConfigs {
        create("release") {
            storeFile = rootProject.file("keystore/release.keystore")
            storePassword = "REDACTED"
            keyAlias = "ipsqr"
            keyPassword = "REDACTED"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            signingConfig = signingConfigs.getByName("release")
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
