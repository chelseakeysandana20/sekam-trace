from flask import Blueprint, render_template

bp = Blueprint("pages", __name__)


@bp.route("/")
def dashboard():
    return render_template("dashboard.html", active="dashboard")


@bp.route("/pasokan")
def supply():
    return render_template("supply/index.html", active="supply")
