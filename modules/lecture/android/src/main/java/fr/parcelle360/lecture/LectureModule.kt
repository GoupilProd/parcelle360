package fr.parcelle360.lecture

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import android.content.Intent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

class LectureModule : Module() {
  private var pending: Promise? = null
  private val code = 40671
  private val photoCode = 40672
  private fun pick(request: Int, promise: Promise) {
      val activity = appContext.currentActivity
      if (activity == null) promise.reject("ACTIVITY", "Écran indisponible", null)
      else activity.runOnUiThread {
        if (pending != null) promise.reject("BUSY", "Lecture en cours", null)
        else {
          pending = promise
          try {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
              type = "image/*"
              addCategory(Intent.CATEGORY_OPENABLE)
            }
            activity.startActivityForResult(intent, request)
          } catch (e: Exception) {
            pending = null
            promise.reject("PICK", "Sélection impossible", e)
          }
        }
      }
    }

  private fun detecter(bitmap: Bitmap): List<Map<String, Double>>? {
    val assets = appContext.reactContext?.assets ?: return null
    val model = assets.open("facade.b64").use { Base64.decode(it.readBytes(), Base64.DEFAULT) }
    val scale = Ouvertures.SIZE.toDouble() / maxOf(bitmap.width, bitmap.height)
    val w = maxOf(1, Math.round(scale * bitmap.width).toInt())
    val h = maxOf(1, Math.round(scale * bitmap.height).toInt())
    val pixels = IntArray(w * h)
    val reduced = Bitmap.createScaledBitmap(bitmap, w, h, true)
    try { reduced.getPixels(pixels, 0, w, 0, 0, w, h) }
    finally { if (reduced !== bitmap) reduced.recycle() }
    return Ouvertures.detect(model, pixels, w, h).also { Nuance.annoter(pixels, w, h, it) }
  }

  private fun analyse(bitmap: Bitmap, preview: Boolean, promise: Promise) {
    // Une indisponibilité du moteur ONNX ne bloque pas le relevé manuel.
    val boxes = try { detecter(bitmap) }
      catch (_: Exception) { null }
      catch (_: LinkageError) { null }
      catch (_: OutOfMemoryError) { null }
    val options = ImageLabelerOptions.Builder().setConfidenceThreshold(0.55f).build()
    val reader = ImageLabeling.getClient(options)
    val jpeg = if (preview) ByteArrayOutputStream().use { out ->
      bitmap.compress(Bitmap.CompressFormat.JPEG, 78, out)
      Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } else ""
    reader.process(InputImage.fromBitmap(bitmap, 0))
      .addOnSuccessListener { labels ->
        promise.resolve(mapOf("labels" to labels.map { it.text }, "jpeg" to jpeg, "ouvertures" to boxes))
      }
      .addOnFailureListener { _ ->
        promise.resolve(mapOf("labels" to emptyList<String>(), "jpeg" to jpeg, "ouvertures" to boxes))
      }
      .addOnCompleteListener { reader.close() }
  }

  private fun street(raw: String): Bitmap {
    val url = URL(raw)
    val host = url.host.lowercase()
    require(url.protocol == "https" && url.userInfo == null && url.port in listOf(-1,443))
    require(listOf("panoramax.ign.fr","panoramax.fr","panoramax.xyz","panoramax.openstreetmap.fr").any {
      host == it || host.endsWith(".$it")
    })
    val connection = url.openConnection() as HttpsURLConnection
    try {
      connection.instanceFollowRedirects = false
      connection.connectTimeout = 7000
      connection.readTimeout = 7000
      require(connection.responseCode == 200)
      val bytes = connection.inputStream.use { input ->
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(16384)
        while (true) {
          val n = input.read(buffer)
          if (n < 0) break
          require(out.size() + n <= 4000000)
          out.write(buffer,0,n)
        }
        out.toByteArray()
      }
      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes,0,bytes.size,options)
      require(options.outWidth in 1..16000 && options.outHeight in 1..16000)
      options.inJustDecodeBounds = false
      while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 1024) options.inSampleSize *= 2
      return requireNotNull(BitmapFactory.decodeByteArray(bytes,0,bytes.size,options))
    } finally { connection.disconnect() }
  }

  private fun visionTask(promise: Promise, action: (android.content.Context) -> Any) {
    val context = appContext.reactContext?.applicationContext
    if (context == null) {
      promise.reject("VISION", "Application indisponible", null)
      return
    }
    Thread {
      try { promise.resolve(action(context)) }
      catch (e: Exception) { promise.reject("VISION", "Analyse locale indisponible", e) }
      catch (e: LinkageError) { promise.reject("VISION", "Appareil incompatible", null) }
      catch (e: OutOfMemoryError) { promise.reject("VISION", "Mémoire insuffisante", null) }
    }.start()
  }

  override fun definition() = ModuleDefinition {
    Name("LectureDpe")
    AsyncFunction("modelePresent") { p: Promise -> visionTask(p) { VisionLocale.present(it) } }
    AsyncFunction("installerModele") { p: Promise -> visionTask(p) { VisionLocale.install(it); true } }
    AsyncFunction("retirerModele") { p: Promise -> visionTask(p) { VisionLocale.remove(it); true } }
    AsyncFunction("indicesVisuels") { jpeg: String, p: Promise ->
      visionTask(p) { VisionLocale.analyse(it, jpeg) }
    }
    AsyncFunction("choisir") { promise: Promise -> pick(code, promise) }
    AsyncFunction("photo") { promise: Promise -> pick(photoCode, promise) }
    AsyncFunction("vueRue") { url: String, promise: Promise ->
      Thread {
        try { analyse(street(url), appContext.reactContext?.let { VisionLocale.present(it) } == true, promise) }
        catch (e: Exception) { promise.reject("IMAGE", "Vue indisponible", e) }
      }.start()
    }
    OnActivityResult { activity, result ->
      if (result.requestCode == code || result.requestCode == photoCode) {
        val promise = pending
        pending = null
        val uri = result.data?.data
        if (promise != null) {
          if (result.resultCode != Activity.RESULT_OK || uri == null) promise.resolve()
          else Thread {
            try {
              if (result.requestCode == photoCode) {
                val resolver = activity.applicationContext.contentResolver
                require(uri.scheme == "content")
                val bitmap = if (android.os.Build.VERSION.SDK_INT >= 28) {
                  android.graphics.ImageDecoder.decodeBitmap(android.graphics.ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
                    decoder.allocator = android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE
                    val scale = minOf(1.0, 900.0 / maxOf(info.size.width, info.size.height))
                    decoder.setTargetSize(maxOf(1,(info.size.width*scale).toInt()), maxOf(1,(info.size.height*scale).toInt()))
                  }
                } else {
                  val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                  resolver.openInputStream(uri).use { BitmapFactory.decodeStream(it,null,options) }
                  while (maxOf(options.outWidth,options.outHeight) / options.inSampleSize > 900) options.inSampleSize *= 2
                  options.inJustDecodeBounds = false
                  requireNotNull(resolver.openInputStream(uri).use { BitmapFactory.decodeStream(it,null,options) })
                }
                analyse(bitmap,true,promise)
                return@Thread
              }
              val image = InputImage.fromFilePath(activity.applicationContext, uri)
              val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
              reader.process(image).addOnSuccessListener { value -> promise.resolve(value.text.take(8000)) }
                .addOnFailureListener { e -> promise.reject("OCR", "Image illisible", e) }
                .addOnCompleteListener { reader.close() }
            } catch (e: Exception) {
              promise.reject("OCR", "Lecture impossible", e)
            }
          }.start()
        }
      }
    }
  }
}
