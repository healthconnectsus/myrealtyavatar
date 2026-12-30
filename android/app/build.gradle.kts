plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

/** The website the app talks to. For a local copy: -Psite=http://10.0.2.2:3000 (debug builds only). */
val site = providers.gradleProperty("site").getOrElse("https://myrealtyavatar.vercel.app").trimEnd('/')

android {
    namespace = "com.myrealtyavatar.app"
    compileSdk { version = release(37) { minorApiLevel = 1 } }

    defaultConfig {
        applicationId = "com.myrealtyavatar.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.3"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "SITE", "\"$site\"")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    // The key is not in the repository. Without it a release build is left unsigned.
    val key = providers.environmentVariable("MRA_KEYSTORE").orNull
    if (key != null) signingConfigs.create("release") {
        storeFile = file(key)
        storePassword = System.getenv("MRA_KEYSTORE_PASSWORD")
        keyAlias = "mra"
        keyPassword = System.getenv("MRA_KEYSTORE_PASSWORD")
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }
    androidResources { noCompress += listOf("mp3", "m4a", "webp") }
    testOptions { unitTests.isReturnDefaultValues = true }
}

/** The advisors, their voices, the pictures and the market figures come from the website's own folders, so there is one copy of each. */
abstract class SiteAssets @Inject constructor(private val files: FileSystemOperations) : DefaultTask() {
    @get:InputDirectory @get:PathSensitive(PathSensitivity.RELATIVE) abstract val pub: DirectoryProperty
    @get:InputFile @get:PathSensitive(PathSensitivity.NONE) abstract val market: RegularFileProperty
    @get:OutputDirectory abstract val out: DirectoryProperty

    @TaskAction fun run() {
        files.sync {
            into(out)
            from(pub) {
                include("avatar/*.js", "avatar/*.webp", "avatar/nina.jpg", "avatar/mateo.jpg", "avatar/amara.jpg", "avatar/aiko.jpg", "voices/*.mp3")
                include("house/front.webp", "house/*-wide.webp", "house/living-soft.jpg")
                exclude("voices/*-deck_*", "voices/*-k_*", "voices/*-note.mp3")
            }
            from(market)
        }
    }
}
val siteAssets = tasks.register<SiteAssets>("siteAssets") {
    pub = rootProject.layout.projectDirectory.dir("../public")
    market = rootProject.layout.projectDirectory.file("../src/lib/market-snapshot.json")
}
androidComponents.onVariants { it.sources.assets?.addGeneratedSourceDirectory(siteAssets, SiteAssets::out) }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.exifinterface:exifinterface:1.4.2")
    implementation("androidx.webkit:webkit:1.18.0")
    for (part in listOf("core", "camera2", "lifecycle", "view")) implementation("androidx.camera:camera-$part:1.7.0")
    for (part in listOf("transformer", "effect", "common")) implementation("androidx.media3:media3-$part:1.11.2")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("junit:junit:4.13.2")
}
