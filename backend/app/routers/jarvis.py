# backend/app/routers/jarvis.py
import os
import json
import asyncio # ✅ NUEVO: Para el timeout
from fastapi import APIRouter, HTTPException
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
        
        # ✅ Envolvemos la llamada en un timeout de 8 segundos
        response = await asyncio.wait_for(
            client.aio.models.generate_content(
                model="gemini-3.8-flash",
                contents=prompt_completo
            ),
            timeout=8.0 # Si Google no responde en 8s, cancelamos
        )
        
        texto_respuesta = response.text.strip()
        print(f"📥 Respuesta de Gemini: {texto_respuesta}")
        
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        return json.loads(texto_respuesta)
        
    except asyncio.TimeoutError:
        print("🚨 Timeout: Gemini tardó más de 8 segundos (posible bloqueo de Railway).")
        # Fallback de emergencia local
        return fallback_manual(request.text)
    except Exception as e:
        print(f"🚨 Error en IA: {str(e)}")
        return fallback_manual(request.text)

# ✅ Función de respaldo mejorada
def fallback_manual(texto):
    texto_lower = texto.lower()
    producto_limpio = texto
    
    # Limpiar frases comunes para quedarnos solo con el producto
    if "precio" in texto_lower or "cuesta" in texto_lower:
        # Quitar "cuanto cuesta", "precio de", "el", "la", "del", signos, etc.
        producto_limpio = texto_lower.replace("cuanto cuesta", "").replace("cuánto cuesta", "").replace("precio de", "").replace("precio del", "").replace("el", "").replace("la", "").replace("los", "").replace("las", "").replace("?", "").strip()
        return {"intent": "PRECIO_PRODUCTO", "entities": {"producto": producto_limpio}}
        
    elif "stock" in texto_lower or "cuanto hay" in texto_lower:
        producto_limpio = texto_lower.replace("stock de", "").replace("stock del", "").replace("cuanto hay de", "").replace("cuanto hay", "").replace("el", "").replace("la", "").replace("los", "").replace("las", "").replace("?", "").strip()
        return {"intent": "STOCK_PRODUCTO", "entities": {"producto": producto_limpio}}
        
    return {"intent": "UNKNOWN", "entities": {}}