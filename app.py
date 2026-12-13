"""cercanIA en la web: las páginas y su orden.

La página de inicio es la web pública de cercanIA (repositorio cercania-web, en web/publica/),
con el simulador de WhatsApp conectado al bot de whatsapp/. El Panel para entidades es la web
nueva de web/. Las páginas anteriores, hechas con Streamlit, siguen ocultas: se abren por su
dirección y las usan las pruebas.
"""
import streamlit as st

from web import publica, puente

st.set_page_config(page_title="cercanIA · Tu derecho, más cerca", page_icon="🚪", layout="centered")

st.navigation(
    [
        st.Page(publica.mostrar, title="cercanIA", icon="🚪", default=True),
        st.Page(puente.mostrar_portal, title="Panel para entidades", icon="📊", url_path="panel_entidades"),
        # Anteriores, ocultas.
        st.Page("paginas/orientacion.py", title="Orientación anterior", url_path="orientacion_anterior", visibility="hidden"),
        st.Page("paginas/mi_pasaporte.py", title="Mi pasaporte", icon="🪪", visibility="hidden"),
        st.Page("paginas/peticion.py", title="Pedir a una entidad", icon="✉️", visibility="hidden"),
        st.Page("paginas/tus_datos.py", title="Tus datos", icon="🔒", visibility="hidden"),
    ],
    position="hidden",
).run()
