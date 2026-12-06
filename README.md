# Battle Ground — APK banane ka tarika

## Tarika A: Bina PC/Android Studio ke (GitHub se, sabse aasaan)
1. github.com par free account banao, naya repository banao.
2. Is poore folder ki saari files (www/, package.json, capacitor.config.json, .github/) repo me upload karo.
3. Repo me **Actions** tab -> **Build APK** -> **Run workflow**.
4. 5-8 minute baad run ke andar **Artifacts -> battleground-apk** download karo.
5. Zip kholo, `app-debug.apk` phone me install karo (Unknown sources allow karna padega).

## Tarika B: PC par (Node 18+, Java 17, Android Studio chahiye)
    npm install
    npx cap add android
    npx cap sync android
    (AndroidManifest me <activity> par android:screenOrientation="sensorLandscape" add karo)
    cd android && ./gradlew assembleDebug
APK yaha milegi: android/app/build/outputs/apk/debug/app-debug.apk

Game update karna ho to www/ ki files badlo, phir dobara build karo.
