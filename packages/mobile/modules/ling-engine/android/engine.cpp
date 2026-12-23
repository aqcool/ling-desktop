#include <jni.h>
#include <node.h>
#include <string>
#include <vector>

extern "C" JNIEXPORT jint JNICALL
Java_expo_modules_lingengine_LingEngineModule_launch(JNIEnv* env, jobject, jobjectArray args) {
  std::string storage;
  std::vector<size_t> offsets;
  const int count = env->GetArrayLength(args);
  for (int i = 0; i < count; ++i) {
    auto arg = static_cast<jstring>(env->GetObjectArrayElement(args, i));
    const char* text = env->GetStringUTFChars(arg, nullptr);
    if (!text) return -1;
    offsets.push_back(storage.size());
    storage.append(text).push_back('\0');
    env->ReleaseStringUTFChars(arg, text);
    env->DeleteLocalRef(arg);
  }
  std::vector<char*> argv;
  for (auto offset : offsets) argv.push_back(storage.data() + offset);
  argv.push_back(nullptr);
  return node::Start(count, argv.data());
}
