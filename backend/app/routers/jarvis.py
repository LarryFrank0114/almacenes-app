# backend/app/routers/jarvis.py
import os
import json
from fastapi import APIRouter
from pydantic import BaseModel
import google.generativeai as genai

# Configurar Gemini
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
model = genai.GenerativeModel('gemini-1.5-flash')

router = APIRouter()

class CommandRequest(BaseModel):
    text: str

PROMPT_SISTEMA = """
Eres JARVIS, un asistente de voz para un sistema de almacenes. 
Tu única tarea es analizar el texto del usuario y devolver un JSON válido con la intención y los datos extraídos.
No devuelvas texto adicional, solo el JSON.

Las intenciones posibles son:
- STOCK_PRODUCTO: requiere "producto"
- PRECIO_PRODUCTO: requiere "producto"
- MOV_SALIDA: requiere "cantidad" (número), "producto", "destino"
- MOV_ENTRADA: requiere "cantidad" (número), "producto", "proveedor"
- TOTAL_PRODUCTOS: no requiere datos
- STOCK_BAJO: no requiere datos
- MOVIMIENTOS_RANGO: requiere "rango" (hoy, ayer, semana, mes)
- MOVIMIENTOS_CATEGORIA: requiere "categoria" y opcionalmente "rango"
- SALUDO: no requiere datos
- UNKNOWN: si no entiendes nada

Ejemplo de entrada: "Jarvis, pásame el precio del cemento"
Ejemplo de salida: {"intent": "PRECIO_PRODUCTO", "entities": {"producto": "cemento"}}

Ejemplo de entrada: "Saca 10 bolsas de cemento para la obra central"
Ejemplo de salida: {"intent": "MOV_SALIDA", "entities": {"cantidad": 10, "producto": "cemento", "destino": "obra central"}}

Ejemplo de entrada: "Dime que movimientos hubo la semana pasada"
Ejemplo de salida: {"intent": "MOVIMIENTOS_RANGO", "entities": {"rango": "semana"}}
"""

@router.post("/parse-command")
async def parse_command(request: CommandRequest):
    try:
        prompt_completo = f"{PROMPT_SISTEMA}\n\nTexto del usuario: {request.text}\nJSON:"
        
        # Llamada a Gemini
        response = model.generate_content(prompt_completo)
        texto_respuesta = response.text.strip()
        
        # Limpiar bloques markdown
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        return json.loads(texto_respuesta)
    except Exception as e:
        print(f"Error en IA: {e}")
        return {"intent": "UNKNOWN", "entities": {}}