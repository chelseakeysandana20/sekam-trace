import os
from flask import Flask, jsonify
from flask_sqlalchemy import SQLAlchemy
from werkzeug.exceptions import HTTPException

db = SQLAlchemy()


def create_app():
    app = Flask(__name__)

    base_dir = os.path.abspath(os.path.dirname(os.path.dirname(__file__)))
    default_db = f"sqlite:///{os.path.join(base_dir, 'sekamtrace.db')}"
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL", default_db)
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    db.init_app(app)

    from app.routes.pages import bp as pages_bp
    from app.routes.api import bp as api_bp

    app.register_blueprint(pages_bp)
    app.register_blueprint(api_bp, url_prefix="/api")

    @app.errorhandler(HTTPException)
    def handle_http_exception(err):
        return jsonify({
            "error": err.name.upper().replace(" ", "_"),
            "message": err.description,
            "details": {},
        }), err.code

    @app.errorhandler(ValueError)
    def handle_value_error(err):
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": str(err),
            "details": {},
        }), 400

    with app.app_context():
        from app import models  # noqa: F401
        from app.services.calc_engine import seed_defaults
        db.create_all()
        seed_defaults()

    return app