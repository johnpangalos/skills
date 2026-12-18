from datetime import timedelta

from typing_extensions import assert_type

import click

assert_type(click.Duration().convert("1h30m", None, None), timedelta)
assert_type(
    click.Duration(min=timedelta(0), max=timedelta(hours=1)).min, timedelta | None
)
assert_type(click.prompt("Wait", type=click.Duration()), timedelta)

general: click.ParamType[timedelta] = click.Duration()
