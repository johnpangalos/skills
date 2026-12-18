from datetime import timedelta

import pytest

import click
import click.types


def _run(runner, type, args, **kwargs):
    @click.command()
    @click.option("--wait", type=type, **kwargs)
    def cli(wait):
        click.echo(repr(wait))

    return runner.invoke(cli, args)


def test_exported():
    assert click.Duration is click.types.Duration


@pytest.mark.parametrize(
    ("value", "expect"),
    [
        ("90s", timedelta(seconds=90)),
        ("5m", timedelta(minutes=5)),
        ("1h30m", timedelta(hours=1, minutes=30)),
        ("2d4h", timedelta(days=2, hours=4)),
        ("1m500ms", timedelta(minutes=1, milliseconds=500)),
        ("1d2h3m4s5ms", timedelta(1, 4, 0, 5, 3, 2)),
        ("500ms", timedelta(milliseconds=500)),
        ("1h0m", timedelta(hours=1)),
        ("90m", timedelta(minutes=90)),
        ("45", timedelta(seconds=45)),
        ("0", timedelta(0)),
        ("0s", timedelta(0)),
    ],
)
def test_convert(runner, value, expect):
    result = _run(runner, click.Duration(), ["--wait", value])
    assert result.exception is None, result.output
    assert result.output == f"{expect!r}\n"


@pytest.mark.parametrize(
    "value",
    [
        # negative
        "-5",
        "-5s",
        "-1h30m",
        "1h-30m",
        # empty and whitespace
        "",
        " ",
        " 5s",
        "5s ",
        "5s\n",
        "1h 30m",
        # wrong order or repeated units
        "30m1h",
        "5s1m",
        "500ms1s",
        "1h1h",
        "1s500ms500ms",
        # malformed
        "s",
        "h30m",
        "1.5s",
        "1e3",
        "+5s",
        "5x",
        "5mss",
        "5sm",
        "1H",
        "1hour",
        "5 s",
        "0x10",
        "1_000s",
        "\u0661\u0662s",  # Arabic-Indic digits
        # too large for timedelta
        "9999999999d",
        "99999999999999999999h",
        "9" * 5000,
    ],
)
def test_invalid(runner, value):
    result = _run(runner, click.Duration(), ["--wait", value])
    assert result.exit_code == 2, result.output
    assert isinstance(result.exception, SystemExit)
    assert "Invalid value for '--wait'" in result.output
    assert "Traceback" not in result.output


@pytest.mark.parametrize(
    ("type", "value", "expect"),
    [
        (click.Duration(min=timedelta(seconds=1)), "1s", timedelta(seconds=1)),
        (click.Duration(max=timedelta(minutes=5)), "5m", timedelta(minutes=5)),
        (click.Duration(max=timedelta(minutes=5)), "4m59s", timedelta(seconds=299)),
        (
            click.Duration(timedelta(seconds=1), timedelta(minutes=5)),
            "300",
            timedelta(minutes=5),
        ),
        (
            click.Duration(timedelta(seconds=1), timedelta(minutes=5)),
            "1000ms",
            timedelta(seconds=1),
        ),
    ],
)
def test_range(runner, type, value, expect):
    result = _run(runner, type, ["--wait", value])
    assert result.exception is None, result.output
    assert result.output == f"{expect!r}\n"


@pytest.mark.parametrize(
    ("type", "value"),
    [
        (click.Duration(min=timedelta(seconds=1)), "999ms"),
        (click.Duration(min=timedelta(seconds=1)), "0"),
        (click.Duration(max=timedelta(minutes=5)), "5m1ms"),
        (click.Duration(timedelta(seconds=1), timedelta(minutes=5)), "1h"),
    ],
)
def test_range_fail(runner, type, value):
    result = _run(runner, type, ["--wait", value])
    assert result.exit_code == 2, result.output
    assert "Invalid value for '--wait'" in result.output
    assert "is not in the range" in result.output


def test_default_values(runner):
    # Defaults go through convert too: a timedelta passes through, an int is
    # seconds, and the range still applies.
    result = _run(runner, click.Duration(), [], default=timedelta(minutes=2))
    assert result.output == f"{timedelta(minutes=2)!r}\n"
    result = _run(runner, click.Duration(), [], default=30)
    assert result.output == f"{timedelta(seconds=30)!r}\n"
    result = _run(runner, click.Duration(), [], default="1h")
    assert result.output == f"{timedelta(hours=1)!r}\n"
    result = _run(
        runner, click.Duration(max=timedelta(minutes=1)), [], default=timedelta(hours=1)
    )
    assert result.exit_code == 2
    result = _run(runner, click.Duration(), [], default=timedelta(seconds=-1))
    assert result.exit_code == 2


def test_help_metavar(runner):
    @click.command()
    @click.option("--wait", type=click.Duration())
    def cli(wait):
        pass

    result = runner.invoke(cli, ["--help"])
    assert "--wait DURATION" in result.output
