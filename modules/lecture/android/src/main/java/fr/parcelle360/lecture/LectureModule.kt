package fr.parcelle360.lecture

import android.app.Activity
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
  override fun definition() = ModuleDefinition {
    Name("LectureDpe")
    AsyncFunction("choisir") { promise: Promise ->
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
            activity.startActivityForResult(intent, code)
          } catch (e: Exception) {
            pending = null
            promise.reject("PICK", "Sélection impossible", e)
          }
        }
      }
    }
    OnActivityResult { activity, result ->
      if (result.requestCode == code) {
        val promise = pending
        pending = null
        val uri = result.data?.data
        if (promise != null) {
          if (result.resultCode != Activity.RESULT_OK || uri == null) promise.resolve()
          else Thread {
            try {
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
