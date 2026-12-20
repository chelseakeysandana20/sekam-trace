"""Shell Flask minimal untuk menyajikan frontend SekamTrace.

CATATAN INTEGRASI (Riki): file ini hanya placeholder agar frontend bisa dijalankan.
Blueprint API (/api/...), config, SQLAlchemy, dan models milik backend dan
sebaiknya di-merge ke sini, bukan ditimpa.
"""
from flask import Flask


def create_app():
    app = Flask(__name__)
    from app.routes.pages import bp as pages_bp
    app.register_blueprint(pages_bp)
    return app
