# backend/app/routers/jarvis.py
import os
import json
import asyncio # ✅ NUEVO: Para controlar el tiempo de espera
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import google.generativeai as genai

genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
# ✅ Usamos gemini-pro o gemini-1.0-pro que son los más estables
model = genai.GenerativeModel('gemini-pro')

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
        
        # ✅ Envolvemos la llamada en un timeout de 10 segundos
        response = await asyncio.wait_for(
            model.generate_content_async(prompt_completo),
            timeout=10.0
        )
        
        texto_respuesta = response.text.strip()
        
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        return json.loads(texto_respuesta)
        
    except asyncio.TimeoutError:
        print("🚨 Error en IA: Timeout de 10 segundos")
        # Si la IA tarda mucho, devolvemos UNKNOWN rápido para que el frontend use reglas locales
        return {"intent": "UNKNOWN", "entities": {}}
    except Exception as e:
        print(f"🚨 Error en IA: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error en Gemini: {str(e)}")