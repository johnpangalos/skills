from datetime import timedelta

import pytest

import click
import click.types


def _run(runner, args, **type_kwargs):
    @click.command()
    @click.option("--wait", type=click.Duration(**type_kwargs))
    def cli(wait):
        click.echo(repr(wait))

    return runner.invoke(cli, args)


@pytest.mark.parametrize(
    ("value", "expect"),
    [
        ("90s", timedelta(seconds=90)),
        ("5m", timedelta(minutes=5)),
        ("1h30m", timedelta(hours=1, minutes=30)),
        ("2d4h", timedelta(days=2, hours=4)),
        ("1m500ms", timedelta(minutes=1, milliseconds=500)),
        ("5ms", timedelta(milliseconds=5)),
        ("1d2h3m4s5ms", timedelta(1, hours=2, minutes=3, seconds=4, milliseconds=5)),
        ("1h0m", timedelta(hours=1)),
        ("30", timedelta(seconds=30)),
        ("0", timedelta(0)),
        ("0s", timedelta(0)),
        ("007s", timedelta(seconds=7)),
    ],
)
def test_valid(runner, value, expect):
    result = _run(runner, ["--wait", value])
    assert result.exception is None, result.output
    assert result.output == f"{expect!r}\n"


@pytest.mark.parametrize(
    "value",
    [
        # order and repetition
        "30m1h",
        "1h1h",
        "500ms1s",
        "1s1m",
        "1ms1ms",
        # malformed
        "",
        "s",
        "ms",
        "1x",
        "1.5h",
        "1h 30m",
        " 5s",
        "5s ",
        "5S",
        "1H",
        "1_000s",
        "\u0663s",
        "\u0663",
        "+5s",
        "+5",
        "1h30",
        "h1",
        "5sec",
        "1e3",
        # too large for timedelta
        "999999999999d",
        "9" * 40,
        # negative
        "-5s",
        "-5",
        "-1h30m",
        "1h-30m",
    ],
)
def test_invalid_is_usage_error(runner, value):
    result = _run(runner, ["--wait", value])
    assert result.exit_code == 2, result.output
    assert "Invalid value for '--wait'" in result.output
    assert "Traceback" not in result.output
    assert not isinstance(result.exception, (TypeError, ValueError, OverflowError))


@pytest.mark.parametrize(
    ("kwargs", "value", "ok"),
    [
        ({"min": timedelta(seconds=1), "max": timedelta(hours=1)}, "1s", True),
        ({"min": timedelta(seconds=1), "max": timedelta(hours=1)}, "1h", True),
        ({"min": timedelta(seconds=1), "max": timedelta(hours=1)}, "60m", True),
        ({"min": timedelta(seconds=1), "max": timedelta(hours=1)}, "999ms", False),
        ({"min": timedelta(seconds=1), "max": timedelta(hours=1)}, "1h0m0s1ms", False),
        ({"min": timedelta(seconds=1), "max": timedelta(hours=1)}, "0", False),
        ({"min": timedelta(minutes=1)}, "59s", False),
        ({"min": timedelta(minutes=1)}, "100d", True),
        ({"max": timedelta(minutes=1)}, "0", True),
        ({"max": timedelta(minutes=1)}, "61", False),
    ],
)
def test_range(runner, kwargs, value, ok):
    result = _run(runner, ["--wait", value], **kwargs)

    if ok:
        assert result.exit_code == 0, result.output
    else:
        assert result.exit_code == 2, result.output
        assert "is not in the range" in result.output


def test_range_message_names_bounds(runner):
    result = _run(
        runner, ["--wait", "2h"], min=timedelta(seconds=1), max=timedelta(hours=1)
    )
    assert "Invalid value for '--wait': 2h is not in the range 1s<=x<=1h." in (
        result.output
    )


@pytest.mark.parametrize(
    ("kwargs", "expect"),
    [
        (
            {"min": timedelta(seconds=1), "max": timedelta(hours=1, minutes=30)},
            "1s<=x<=1h30m",
        ),
        ({"min": timedelta(milliseconds=500)}, "x>=500ms"),
        ({"max": timedelta(days=2)}, "x<=2d"),
    ],
)
def test_help_shows_range(runner, kwargs, expect):
    result = _run(runner, ["--help"], **kwargs)
    assert result.exit_code == 0
    assert expect in result.output


def test_help_without_bounds_has_no_range(runner):
    result = _run(runner, ["--help"])
    assert "x>=" not in result.output and "x<=" not in result.output


def test_timedelta_default_passes_through(runner):
    @click.command()
    @click.option("--wait", type=click.Duration(), default=timedelta(minutes=5))
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, [])
    assert result.output == f"{timedelta(minutes=5)!r}\n"


def test_string_default_is_converted(runner):
    @click.command()
    @click.option("--wait", type=click.Duration(), default="1h30m")
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, [])
    assert result.output == f"{timedelta(hours=1, minutes=30)!r}\n"


@pytest.mark.parametrize(
    "default",
    [timedelta(seconds=-1), timedelta(hours=2)],
)
def test_timedelta_default_is_checked(runner, default):
    @click.command()
    @click.option(
        "--wait", type=click.Duration(max=timedelta(hours=1)), default=default
    )
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, [])
    assert result.exit_code == 2, result.output
    assert "Traceback" not in result.output


def test_envvar(runner):
    @click.command()
    @click.option("--wait", type=click.Duration(), envvar="WAIT")
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, [], env={"WAIT": "2d4h"})
    assert result.output == f"{timedelta(days=2, hours=4)!r}\n"


def test_argument(runner):
    @click.command()
    @click.argument("wait", type=click.Duration())
    def cli(wait):
        click.echo(repr(wait))

    result = runner.invoke(cli, ["1m500ms"])
    assert result.output == f"{timedelta(minutes=1, milliseconds=500)!r}\n"
    result = runner.invoke(cli, ["--", "-5s"])
    assert result.exit_code == 2
    assert "Invalid value for 'WAIT'" in result.output


def test_exports():
    assert click.Duration is click.types.Duration
    assert issubclass(click.Duration, click.ParamType)


def test_info_dict_and_repr():
    t = click.Duration(min=timedelta(seconds=1), max=timedelta(hours=1))
    assert t.to_info_dict() == {
        "param_type": "Duration",
        "name": "duration",
        "min": timedelta(seconds=1),
        "max": timedelta(hours=1),
    }
    assert repr(t) == "<Duration 1s<=x<=1h>"
    assert repr(click.Duration()) == "<Duration>"
