import sys, numpy as np, onnxruntime as ort, wave
from ai_edge_litert.interpreter import Interpreter
OWW, WAV = sys.argv[1], sys.argv[2]
with wave.open(WAV) as w: x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
x = np.concatenate([np.zeros(8000, np.float32), x, np.zeros(16000, np.float32)])
mo = ort.InferenceSession(f"{OWW}/melspectrogram.onnx").run(None, {"input": x[None,:]})[0].squeeze()
it = Interpreter(model_path=f"{OWW}/melspectrogram.tflite")
inp = it.get_input_details()[0]; print("mel tflite entrada", inp["shape"], inp["dtype"], "saída", it.get_output_details()[0]["shape"])
it.resize_tensor_input(inp["index"], [1, len(x)]); it.allocate_tensors()
it.set_tensor(inp["index"], x[None,:]); it.invoke()
mt = it.get_tensor(it.get_output_details()[0]["index"]).squeeze()
print("mel: onnx", mo.shape, "tflite", mt.shape, "maior diferença", np.abs(mo-mt).max())
m = mt/10 + 2
e1 = ort.InferenceSession(f"{OWW}/embedding_model.onnx")
win = np.stack([m[i:i+76] for i in range(0, m.shape[0]-76+1, 8)])[...,None].astype(np.float32)
eo = e1.run(None, {e1.get_inputs()[0].name: win})[0].reshape(len(win), -1)
ie = Interpreter(model_path=f"{OWW}/embedding_model.tflite")
d = ie.get_input_details()[0]; print("emb tflite entrada", d["shape"])
ie.resize_tensor_input(d["index"], [1, 76, 32, 1]); ie.allocate_tensors()
et = []
for k in range(len(win)):
    ie.set_tensor(d["index"], win[k:k+1]); ie.invoke(); et.append(ie.get_tensor(ie.get_output_details()[0]["index"]).reshape(-1))
et = np.array(et)
print("impressão: maior diferença", np.abs(eo-et).max(), "escala", np.abs(eo).max())
