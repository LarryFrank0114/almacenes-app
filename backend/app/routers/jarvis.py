# backend/app/routers/jarvis.py
import os
import json
import asyncio
import tempfile
from fastapi import APIRouter, HTTPException, File, UploadFile, Body
from pydantic import BaseModel
from google import genai
import whisper
import imageio_ffmpeg  # ✅ Importante

# ✅ FORZAR EL USO DEL FFMPEG DE IMAGEIO
# Esto le dice a Whisper que use el ffmpeg que instalamos con pip
try:
    os.environ["PATH"] += os.pathsep + os.path.dirname(imageio_ffmpeg.get_ffmpeg_exe())
    print("✅ ffmpeg de imageio configurado en el PATH")
except Exception as e:
    print(f"⚠️ Advertencia al configurar ffmpeg: {e}")

# Configurar Gemini
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
router = APIRouter()

# ✅ Cargar modelo Whisper (tiny para no saturar Railway)
print("Cargando modelo Whisper...")
whisper_model = whisper.load_model("tiny")
print("Modelo Whisper cargado con éxito.")

class CommandRequest(BaseModel):
    text: str

PROMPT_SISTEMA = """
Eres JARVIS, un asistente experto en gestión de almacenes. 
Tu única función es analizar el texto y devolver un JSON con la intención y los datos.
DEVUELVE SOLO EL JSON, sin explicaciones, sin formato markdown.

Intenciones válidas:
- STOCK_PRODUCTO: {"producto": "nombre"}
- PRECIO_PRODUCTO: {"producto": "nombre"}
- MOV_SALIDA: {"cantidad": 10, "producto": "nombre", "destino": "lugar"}
- MOV_ENTRADA: {"cantidad": 10, "producto": "nombre", "proveedor": "nombre"}
- TOTAL_PRODUCTOS
- STOCK_BAJO
- MOVIMIENTOS_RANGO: {"rango": "hoy" | "ayer" | "semana" | "mes"}
- CATEGORIA_PRODUCTOS: {"categoria": "nombre"}
- SALUDO
- UNKNOWN
"""

@router.post("/parse-command")
async def parse_command(request: CommandRequest):
    try:
        prompt_completo = f"{PROMPT_SISTEMA}\n\nUsuario: {request.text}\nTu JSON:"
        print(f"🚀 Enviando a Gemini: {request.text}")
        
        response = await asyncio.wait_for(
            client.aio.models.generate_content(
                model="gemini-3.8-flash",
                contents=prompt_completo
            ),
            timeout=6.0
        )
        
        texto_respuesta = response.text.strip()
        print(f"📥 Respuesta de Gemini: {texto_respuesta}")
        
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        return json.loads(texto_respuesta)
        
    except Exception as e:
        print(f"🚨 Error en IA o Timeout: {str(e)}")
        # Si Gemini falla, devolvemos UNKNOWN y el frontend usa reglas locales
        return {"intent": "UNKNOWN", "entities": {}}

@router.post("/transcribe")
async def transcribe_audio(file: bytes = Body(..., media_type="audio/webm")):
    try:
        print(f"📦 Recibiendo audio de {len(file)} bytes")
        
        # Guardamos los bytes en un archivo temporal
        with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as temp_audio:
            temp_audio.write(file)
            temp_path = temp_audio.name
            
        print(f"💾 Archivo guardado en: {temp_path}")
        print(f"📏 Tamaño del archivo: {os.path.getsize(temp_path)} bytes")

        print("🎤 Transcribiendo audio con Whisper...")
        # Intentamos transcribir
        result = whisper_model.transcribe(temp_path, language="es", fp16=False)
        
        os.remove(temp_path)
        
        texto_final = result["text"].strip()
        print(f"📝 Whisper transcribió: '{texto_final}'")
        
        if not texto_final:
            return {"text": "No se detectó voz clara en el audio."}
            
        return {"text": texto_final}
        
    except Exception as e:
        # ✅ IMPRIMIMOS EL ERROR COMPLETO EN LOS LOGS
        import traceback
        print("🚨 ERROR FATAL EN WHISPER:")
        traceback.print_exc() 
        raise HTTPException(status_code=500, detail=f"Error en transcripción: {str(e)}")