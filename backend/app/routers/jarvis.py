# backend/app/routers/jarvis.py
import os
import json
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from google import genai # ✅ Nueva librería

# El cliente se inicializa con la API Key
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
        
        # ✅ Usamos el modelo recomendado y la nueva sintaxis
        response = client.models.generate_content(
            model="gemini-3.8-flash",
            contents=prompt_completo
        )
        
        texto_respuesta = response.text.strip()
        
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        return json.loads(texto_respuesta)
        
    except Exception as e:
        print(f"🚨 Error en IA: {str(e)}")
        # Si falla, devolvemos UNKNOWN para que el frontend use las reglas locales
        return {"intent": "UNKNOWN", "entities": {}}