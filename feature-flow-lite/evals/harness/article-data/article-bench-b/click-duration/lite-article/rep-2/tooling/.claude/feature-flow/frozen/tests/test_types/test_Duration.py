from datetime import timedelta

import pytest

import click
import click.types


@pytest.fixture
def cli():
    @click.command()
    @click.option("--wait", type=click.Duration())
    def cli(wait):
        click.echo(repr(wait))

    return cli


@pytest.mark.parametrize(
    ("value", "expect"),
    [
        ("90s", timedelta(seconds=90)),
        ("5m", timedelta(minutes=5)),
        ("1h30m", timedelta(hours=1, minutes=30)),
        ("2d4h", timedelta(days=2, hours=4)),
        ("1m500ms", timedelta(minutes=1, milliseconds=500)),
        ("90", timedelta(seconds=90)),
        ("0", timedelta(0)),
        ("0s", timedelta(0)),
        ("1500ms", timedelta(seconds=1, milliseconds=500)),
        ("1d2h3m4s5ms", timedelta(days=1, hours=2, minutes=3, seconds=4, milliseconds=5)),
        ("1h0m", timedelta(hours=1)),
        ("05m", timedelta(minutes=5)),
        ("90m", timedelta(minutes=90)),
    ],
)
def test_valid(runner, cli, value, expect):
    result = runner.invoke(cli, ["--wait", value])
    assert result.exit_code == 0, result.output
    assert result.output == f"{expect!r}\n"


@pytest.mark.parametrize(
    "value",
    [
        "",
        "h",
        "ms",
        "1x",
        "1H",
        "1.5h",
        "1,5h",
        "1h 30m",
        "+5",
        "+5s",
        "1h1h",
        "30m1h",
        "1ms1s",
        "1s1m",
        "1hh",
        "1h30",
        "s30",
        "1e3s",
        "\u0661\u0662s",  # Arabic-Indic digits
        "1_000s",
        "0x10s",
        "inf",
        "nan",
    ],
)
def test_malformed(runner, cli, value):
    result = runner.invoke(cli, ["--wait", value])
    assert result.exit_code == 2, result.output
    assert result.exception is None or isinstance(result.exception, SystemExit)
    assert "Invalid value for '--wait'" in result.output
    assert "is not a valid duration" in result.output


@pytest.mark.parametrize("value", ["-5", "-5s", "-1h30m", "-1ms"])
def test_negative(runner, cli, value):
    result = runner.invoke(cli, ["--wait", value])
    assert result.exit_code == 2, result.output
    assert "Invalid value for '--wait'" in result.output
    assert "negative" in result.output


@pytest.mark.parametrize("value", ["99999999999d", "9" * 30, "9" * 5000 + "s"])
def test_huge(runner, cli, value):
    result = runner.invoke(cli, ["--wait", value])
    assert result.exit_code == 2, result.output
    assert "Invalid value for '--wait'" in result.output


@pytest.mark.parametrize(
    ("type", "value", "expect"),
    [
        (click.Duration(min=timedelta(seconds=10)), "10s", timedelta(seconds=10)),
        (click.Duration(max=timedelta(hours=1)), "60m", timedelta(hours=1)),
        (
            click.Duration(timedelta(seconds=1), timedelta(minutes=1)),
            "30s",
            timedelta(seconds=30),
        ),
        (click.Duration(max=timedelta(hours=1)), "0", timedelta(0)),
    ],
)
def test_range(type, value, expect):
    assert type.convert(value, None, None) == expect


@pytest.mark.parametrize(
    ("type", "value", "expect"),
    [
        (click.Duration(min=timedelta(seconds=10)), "9s999ms", "x>=10s"),
        (click.Duration(max=timedelta(hours=1)), "1h1ms", "x<=1h"),
        (
            click.Duration(timedelta(seconds=1), timedelta(minutes=1, seconds=30)),
            "2m",
            "1s<=x<=1m30s",
        ),
    ],
)
def test_range_fail(type, value, expect):
    with pytest.raises(click.BadParameter) as exc_info:
        type.convert(value, None, None)

    assert f"is not in the range {expect}." in exc_info.value.message


def test_range_cli(runner):
    @click.command()
    @click.option(
        "--wait",
        type=click.Duration(min=timedelta(seconds=1), max=timedelta(hours=1)),
    )
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, ["--wait", "2h"])
    assert result.exit_code == 2
    assert "Invalid value for '--wait': 2h is not in the range 1s<=x<=1h." in (
        result.output
    )

    result = runner.invoke(cli, ["--help"])
    assert "--wait DURATION" in result.output
    assert "[1s<=x<=1h]" in result.output


def test_python_values():
    type = click.Duration(max=timedelta(minutes=1))
    assert type.convert(timedelta(seconds=5), None, None) == timedelta(seconds=5)
    assert type.convert(30, None, None) == timedelta(seconds=30)

    for bad in (timedelta(seconds=-1), timedelta(minutes=2), -1, 1.5, True):
        with pytest.raises(click.BadParameter):
            type.convert(bad, None, None)


def test_default_timedelta(runner):
    @click.command()
    @click.option("--wait", type=click.Duration(), default=timedelta(minutes=5))
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, [])
    assert result.output == f"{timedelta(minutes=5)!r}\n"


def test_exports():
    assert click.Duration is click.types.Duration
    assert isinstance(click.Duration(), click.ParamType)


def test_info_dict_and_repr():
    type = click.Duration(min=timedelta(seconds=1))
    assert type.to_info_dict() == {
        "param_type": "Duration",
        "name": "duration",
        "min": timedelta(seconds=1),
        "max": None,
    }
    assert repr(type) == "<Duration x>=1s>"
    assert repr(click.Duration()) == "DURATION"
