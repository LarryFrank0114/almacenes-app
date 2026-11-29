# backend/app/routers/jarvis.py
import os
import json
from fastapi import APIRouter
from pydantic import BaseModel
import google.generativeai as genai

# Configurar Gemini
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
# Usamos gemini-1.5-flash por su velocidad y cuota gratuita
model = genai.GenerativeModel('gemini-1.5-flash')

router = APIRouter()

class CommandRequest(BaseModel):
    text: str

# ✅ PROMPT MEJORADO: Más estricto y con ejemplos de almacén
PROMPT_SISTEMA = """
Eres JARVIS, un asistente experto en gestión de almacenes. 
Tu única función es analizar el texto y devolver un JSON con la intención y los datos.
DEVUELVE SOLO EL JSON, sin explicaciones, sin formato markdown, sin ```json.

Intenciones válidas:
- STOCK_PRODUCTO: Si preguntan por cantidad/stock. Ej: "stock de cemento", "cuanto hay de acero"
  → entities: {"producto": "nombre del producto"}
- PRECIO_PRODUCTO: Si preguntan por costo/precio. Ej: "cuanto cuesta el cemento", "precio de acero"
  → entities: {"producto": "nombre del producto"}
- MOV_SALIDA: Si quieren sacar/restar productos. Ej: "saca 10 cementos para la obra A"
  → entities: {"cantidad": 10, "producto": "cemento", "destino": "obra A"}
- MOV_ENTRADA: Si quieren ingresar/sumar productos. Ej: "entrada de 50 aceros del proveedor X"
  → entities: {"cantidad": 50, "producto": "acero", "proveedor": "X"}
- TOTAL_PRODUCTOS: "cuantos productos hay en total"
- STOCK_BAJO: "productos con stock bajo", "que me falta"
- MOVIMIENTOS_RANGO: "movimientos de hoy", "que paso ayer", "movimientos de la semana"
  → entities: {"rango": "hoy" | "ayer" | "semana" | "mes"}
- SALUDO: "hola", "buenos dias"
- UNKNOWN: Si no se entiende nada.

Ejemplos:
Usuario: "cuanto cuesta el cemento portland?"
Tu JSON: {"intent": "PRECIO_PRODUCTO", "entities": {"producto": "cemento portland"}}

Usuario: "dime el stock del acero corrugado"
Tu JSON: {"intent": "STOCK_PRODUCTO", "entities": {"producto": "acero corrugado"}}

Usuario: "registra una salida de 5 bolsas de cemento para la obra central"
Tu JSON: {"intent": "MOV_SALIDA", "entities": {"cantidad": 5, "producto": "cemento", "destino": "obra central"}}
"""

@router.post("/parse-command")
async def parse_command(request: CommandRequest):
    try:
        prompt_completo = f"{PROMPT_SISTEMA}\n\nUsuario: {request.text}\nTu JSON:"
        
        # Llamada a Gemini
        response = model.generate_content(prompt_completo)
        texto_respuesta = response.text.strip()
        
        # Limpiar bloques markdown si Gemini los añade a pesar de las instrucciones
        if texto_respuesta.startswith("```json"):
            texto_respuesta = texto_respuesta.replace("```json", "").replace("```", "").strip()
        elif texto_respuesta.startswith("```"):
            texto_respuesta = texto_respuesta.replace("```", "").strip()

        resultado = json.loads(texto_respuesta)
        
        # Si Gemini devolvió UNKNOWN, intentamos un fallback local rápido en el backend
        if resultado.get("intent") == "UNKNOWN":
            # Fallback manual por si la IA falla
            texto_lower = request.text.lower()
            if "precio" in texto_lower or "cuesta" in texto_lower:
                return {"intent": "PRECIO_PRODUCTO", "entities": {"producto": request.text}}
            elif "stock" in texto_lower or "cuanto hay" in texto_lower:
                return {"intent": "STOCK_PRODUCTO", "entities": {"producto": request.text}}

        return resultado

    except Exception as e:
        print(f"🚨 Error en IA: {e}")
        # Fallback de emergencia
        return {"intent": "UNKNOWN", "entities": {}}