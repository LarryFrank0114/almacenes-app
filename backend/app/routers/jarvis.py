# backend/app/routers/jarvis.py
import os
import json
from fastapi import APIRouter, HTTPException # ✅ Importante para lanzar el error
from pydantic import BaseModel
import google.generativeai as genai

genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
model = genai.GenerativeModel('gemini-3.8-flash')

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
        response = model.generate_content(prompt_completo)
        texto_respuesta = response.text.strip()
        
        # Limpieza por si Gemini añade markdown
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        return json.loads(texto_respuesta)
        
    except Exception as e:
        # ✅ ¡AQUÍ ESTÁ LA MAGIA! Si falla, Swagger mostrará el error real
        print(f"🚨 Error en IA: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error en Gemini: {str(e)}")