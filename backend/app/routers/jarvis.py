# backend/app/routers/jarvis.py
import os
import json
import asyncio
from fastapi import APIRouter
from pydantic import BaseModel
from google import genai

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
router = APIRouter()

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
        # ✅ Si Gemini falla, NO inventamos nada. Devolvemos UNKNOWN.
        # El frontend usará intents.js que es exacto.
        print(f"🚨 Error en IA o Timeout: {str(e)}")
        return {"intent": "UNKNOWN", "entities": {}}