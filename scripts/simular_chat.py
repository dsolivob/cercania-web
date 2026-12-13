"""Conversa con el bot de cercanIA desde la terminal, sin WhatsApp.

Uso:  py scripts/simular_chat.py  [celular_ficticio]
Ejemplo con un caso demo propio:  py scripts/simular_chat.py 573100002027
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server.bot.engine import Motor  # noqa: E402


def mostrar(mensajes):
    for m in mensajes:
        print("\n\033[32mcercanIA ›\033[0m " + m["texto"].replace("\n", "\n           "))
        for i, o in enumerate(m.get("opciones") or [], 1):
            print(f"           [{o['id']}] {o['titulo']}")


def main():
    celular = sys.argv[1] if len(sys.argv) > 1 else "573000000000"
    motor = Motor()
    print("Simulador de cercanIA. Escribe como en WhatsApp. Usa el id entre [ ] para pulsar un botón. Ctrl+C para salir.")
    mostrar(motor.responder(f"wa:{celular}", "hola"))
    try:
        while True:
            mostrar(motor.responder(f"wa:{celular}", input("\n\033[36mTú ›\033[0m ")))
    except (KeyboardInterrupt, EOFError):
        print("\nHasta pronto.")


if __name__ == "__main__":
    main()
