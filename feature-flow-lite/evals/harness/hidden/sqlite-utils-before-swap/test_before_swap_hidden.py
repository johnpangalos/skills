"""Hidden tests for before_swap= on table.transform() and table.extract()."""

import sqlite3 as stdlib_sqlite3

import pytest
from click.testing import CliRunner

from sqlite_utils import Database, cli
from sqlite_utils.db import AlterError, ForeignKey


class Cancel(Exception):
    pass


def snapshot(db):
    "Everything a cancelled operation has to leave as it was"
    names = [r[0] for r in db.execute("select name from sqlite_master where type = 'table'").fetchall()]
    return (
        db.execute("select type, name, tbl_name, sql from sqlite_master order by type, name").fetchall(),
        {n: db.execute('select * from "{}"'.format(n.replace('"', '""'))).fetchall() for n in names},
    )


def pragmas(db):
    return {
        name: db.execute(f"PRAGMA {name}").fetchone()[0]
        for name in ("foreign_keys", "defer_foreign_keys", "legacy_alter_table")
    }


@pytest.fixture
def dogs(fresh_db):
    table = fresh_db.table("dogs")
    table.insert_all([{"id": i, "name": f"Dog {i}", "age": str(i)} for i in range(1, 251)], pk="id")
    table.create_index(["name"])
    return table


@pytest.fixture
def trees(fresh_db):
    fresh_db.table("owners").insert({"id": 5, "name": "City"}, pk="id")
    table = fresh_db.table("trees")
    table.insert_all(
        [
            {"id": 1, "species": "Oak", "height": 10, "owner_id": 5},
            {"id": 2, "species": "Palm", "height": 20, "owner_id": 5},
            {"id": 3, "species": None, "height": 30, "owner_id": None},
            {"id": 4, "species": "Oak", "height": 40, "owner_id": 5},
        ],
        pk="id",
        foreign_keys=[("owner_id", "owners", "id")],
    )
    table.create_index(["height"])
    return table


# transform()


@pytest.mark.parametrize("name", ["dogs", 'my "good" dogs', "it's [odd]", "Dogs"])
@pytest.mark.parametrize("keep_table", [None, "backup"])
def test_transform_calls_it_once_between_copy_and_swap(fresh_db, name, keep_table):
    table = fresh_db.table(name)
    rows = [{"id": i, "first": f"F{i}", "last": f"L{i}"} for i in range(1, 121)]
    table.insert_all(rows, pk="id")
    table.create_index(["first"], index_name="idx_first")
    schema = table.schema
    calls = []

    def callback(original, replacement):
        calls.append((original, replacement))
        assert type(original) is str and type(replacement) is str
        assert original == name and replacement != name
        assert fresh_db.conn.in_transaction
        # nothing has been dropped, renamed or stripped of its indexes yet
        assert set(fresh_db.table_names()) == {original, replacement}
        old, new = fresh_db.table(original), fresh_db.table(replacement)
        assert old.schema == schema
        assert [index.name for index in old.indexes] == ["idx_first"]
        assert list(old.rows) == rows
        assert list(new.rows) == [{"id": r["id"], "name": r["first"]} for r in rows]

    result = table.transform(rename={"first": "name"}, drop={"last"}, keep_table=keep_table, before_swap=callback)
    assert result is table
    assert len(calls) == 1
    assert set(fresh_db.table_names()) == {name} | ({keep_table} if keep_table else set())
    assert list(table.rows) == [{"id": r["id"], "name": r["first"]} for r in rows]
    assert [(i.name, i.columns) for i in table.indexes] == [("idx_first", ["name"])]
    if keep_table:
        assert list(fresh_db.table(keep_table).rows) == rows
    assert not fresh_db.conn.in_transaction


def test_transform_keeps_what_the_callback_writes(fresh_db, dogs):
    def callback(original, replacement):
        new = fresh_db.table(replacement)
        new.update(1, {"name": "Cleo"})
        new.insert({"id": 999, "name": "Extra", "age": 3})
        new.delete(2)
        fresh_db.execute(f'update "{replacement}" set age = 77 where id = 3')
        fresh_db.table("audit").insert({"was": original})
        return False

    dogs.transform(types={"age": int}, before_swap=callback)
    assert dogs.count == 250
    assert dogs.get(1) == {"id": 1, "name": "Cleo", "age": 1}
    assert dogs.get(3)["age"] == 77
    assert dogs.get(999)["name"] == "Extra"
    assert dogs.count_where("id = 2") == 0
    assert list(fresh_db.table("audit").rows) == [{"was": "dogs"}]
    assert not fresh_db.conn.in_transaction


def test_transform_without_changes_still_calls_it(fresh_db, dogs):
    calls = []
    dogs.transform(before_swap=lambda *args: calls.append(args))
    assert len(calls) == 1
    assert dogs.count == 250


@pytest.mark.parametrize("foreign_keys", [0, 1])
@pytest.mark.parametrize("legacy", [0, 1])
@pytest.mark.parametrize("keep_table", [None, "backup"])
@pytest.mark.parametrize("outer", [False, True])
def test_transform_cancel(fresh_db, dogs, foreign_keys, legacy, keep_table, outer):
    fresh_db.execute(f"PRAGMA foreign_keys={foreign_keys}")
    fresh_db.execute(f"PRAGMA legacy_alter_table={legacy}")
    error = Cancel("no")

    def callback(original, replacement):
        fresh_db.table(original).update(1, {"name": "Changed"})
        fresh_db.table(replacement).delete(3)
        fresh_db.table("audit").insert({"was": original})
        raise error

    def cancel():
        before = snapshot(fresh_db), pragmas(fresh_db)
        with pytest.raises(Cancel) as raised:
            dogs.transform(types={"age": int}, keep_table=keep_table, before_swap=callback)
        assert raised.value is error
        assert (snapshot(fresh_db), pragmas(fresh_db)) == before

    if outer:
        with fresh_db.atomic():
            dogs.insert({"id": 1000, "name": "Earlier write", "age": "4"})
            cancel()
            # the caller's own transaction is still theirs to finish
            assert fresh_db.conn.in_transaction
            dogs.insert({"id": 1001, "name": "Later write", "age": "4"})
        assert dogs.count_where("id >= 1000") == 2
    else:
        cancel()
    assert not fresh_db.conn.in_transaction
    dogs.transform(types={"age": int})
    assert dogs.columns_dict["age"] is int


def test_transform_cancel_on_disk(tmp_path):
    path = str(tmp_path / "dogs.db")
    db = Database(path)
    db.table("dogs").insert({"id": 1, "age": "05"}, pk="id")

    def callback(original, replacement):
        raise Cancel

    with pytest.raises(Cancel):
        db.table("dogs").transform(types={"age": int}, before_swap=callback)
    other = stdlib_sqlite3.connect(path, timeout=0.1)
    assert other.execute("select name from sqlite_master").fetchall() == [("dogs",)]
    assert other.execute("select * from dogs").fetchall() == [(1, "05")]
    other.execute("insert into dogs values (2, '06')")  # not locked by a leftover transaction
    other.commit()
    other.close()


@pytest.mark.parametrize("outer", [False, True])
def test_transform_foreign_key_check_covers_the_callback(fresh_db, trees, outer):
    fresh_db.execute("PRAGMA foreign_keys=ON")
    before = snapshot(fresh_db), pragmas(fresh_db)

    def callback(original, replacement):
        fresh_db.execute(f'update "{replacement}" set owner_id = 12345 where id = 1')

    def attempt():
        with pytest.raises(stdlib_sqlite3.IntegrityError):
            trees.transform(rename={"height": "metres"}, before_swap=callback)

    if outer:
        with fresh_db.atomic():
            attempt()
    else:
        attempt()
    assert (snapshot(fresh_db), pragmas(fresh_db)) == before


def test_transform_sql_is_unchanged(fresh_db):
    table = fresh_db.table("dogs")
    table.insert({"id": 1, "name": "Cleo", "age": "5"}, pk="id")
    table.create_index(["name"])
    kwargs = {"rename": {"name": "title"}, "types": {"age": int}, "tmp_suffix": "x"}
    create = (
        'CREATE TABLE "dogs_new_x" (\n   "id" INTEGER PRIMARY KEY,\n   "title" TEXT,\n   "age" INTEGER\n);'
    )
    copy = (
        'INSERT INTO "dogs_new_x" ("rowid", "id", "title", "age")\n'
        '   SELECT "rowid", "id", "name", NULLIF("age", \'\') FROM "dogs";'
    )
    drop_index = 'DROP INDEX IF EXISTS "idx_dogs_name";'
    legacy_on, legacy_off = "PRAGMA legacy_alter_table=ON;", "PRAGMA legacy_alter_table=OFF;"
    swap = 'ALTER TABLE "dogs_new_x" RENAME TO "dogs";'
    create_index = 'CREATE INDEX "idx_dogs_name" ON "dogs" ("title")'
    assert table.transform_sql(**kwargs) == [
        create, copy, drop_index, 'DROP TABLE "dogs";', legacy_on, swap, legacy_off, create_index,
    ]
    assert table.transform_sql(keep_table="old", **kwargs) == [
        create, copy, drop_index, legacy_on, 'ALTER TABLE "dogs" RENAME TO "old";', swap, legacy_off, create_index,
    ]
    with pytest.raises(TypeError):
        table.transform_sql(before_swap=lambda a, b: None)


# extract()


@pytest.mark.parametrize("foreign_keys", [0, 1])
@pytest.mark.parametrize("existing_lookup", [False, True])
def test_extract_callback_sees_the_finished_replacement(fresh_db, trees, foreign_keys, existing_lookup):
    fresh_db.execute(f"PRAGMA foreign_keys={foreign_keys}")
    if existing_lookup:
        fresh_db.table("kinds").insert({"id": 10, "name": "Palm"}, pk="id")
    original_rows = list(trees.rows)
    calls = []
    seen = {}

    def callback(original, replacement):
        calls.append((original, replacement))
        assert original == "trees" and replacement != "trees"
        assert fresh_db.conn.in_transaction
        old, new = fresh_db.table(original), fresh_db.table(replacement)
        # the original may carry a temporary extra column, but has all it had before
        assert [{k: row[k] for k in original_rows[0]} for row in old.rows] == original_rows
        assert list(new.columns_dict) == ["id", "kind_id", "height", "owner_id"]
        assert sorted(new.foreign_keys) == [
            ForeignKey(replacement, "kind_id", "kinds", "id"),
            ForeignKey(replacement, "owner_id", "owners", "id"),
        ]
        joined = fresh_db.execute(
            f'select r.id, kinds.name from "{replacement}" r left join kinds on kinds.id = r.kind_id order by r.id'
        ).fetchall()
        assert joined == [(1, "Oak"), (2, "Palm"), (3, None), (4, "Oak")]
        seen["schema"] = new.schema.replace(replacement, "trees")
        new.update(1, {"height": 11})

    result = trees.extract(
        "species", table="kinds", fk_column="kind_id", rename={"species": "name"}, before_swap=callback
    )
    assert result is trees
    assert len(calls) == 1
    assert trees.schema == seen["schema"]
    assert sorted(trees.foreign_keys) == [
        ForeignKey("trees", "kind_id", "kinds", "id"),
        ForeignKey("trees", "owner_id", "owners", "id"),
    ]
    assert [index.columns for index in trees.indexes] == [["height"]]
    assert set(fresh_db.table_names()) == {"owners", "trees", "kinds"}
    ids = {row["name"]: row["id"] for row in fresh_db.table("kinds").rows}
    assert set(ids) == {"Oak", "Palm"}
    assert list(trees.rows) == [
        {"id": 1, "kind_id": ids["Oak"], "height": 11, "owner_id": 5},
        {"id": 2, "kind_id": ids["Palm"], "height": 20, "owner_id": 5},
        {"id": 3, "kind_id": None, "height": 30, "owner_id": None},
        {"id": 4, "kind_id": ids["Oak"], "height": 40, "owner_id": 5},
    ]
    assert not fresh_db.conn.in_transaction


def test_extract_several_columns(fresh_db):
    people = fresh_db.table('the "people"')
    people.insert_all(
        [
            {"id": 1, "city": "Paris", "country": "FR"},
            {"id": 2, "city": None, "country": "FR"},
            {"id": 3, "city": None, "country": None},
        ],
        pk="id",
    )
    calls = []

    def callback(original, replacement):
        calls.append(original)
        old = {row["id"]: (row["city"], row["country"]) for row in fresh_db.table(original).rows}
        assert old == {1: ("Paris", "FR"), 2: (None, "FR"), 3: (None, None)}
        new = fresh_db.table(replacement)
        assert [fk.other_table for fk in new.foreign_keys] == ["city_country"]
        for row in new.rows:
            place = row["city_country_id"]
            if place is None:
                assert row["id"] == 3
            else:
                looked_up = fresh_db.table("city_country").get(place)
                assert (looked_up["city"], looked_up["country"]) == old[row["id"]]

    people.extract(["city", "country"], before_swap=callback)
    assert calls == ['the "people"']
    assert fresh_db.table("city_country").count == 2


@pytest.mark.parametrize("foreign_keys", [0, 1])
@pytest.mark.parametrize("existing_lookup", [False, True])
@pytest.mark.parametrize("outer", [False, True])
def test_extract_cancel(fresh_db, trees, foreign_keys, existing_lookup, outer):
    fresh_db.execute(f"PRAGMA foreign_keys={foreign_keys}")
    if existing_lookup:
        fresh_db.table("species").insert({"id": 1, "species": "Palm"}, pk="id")
    error = Cancel("no")

    def callback(original, replacement):
        assert fresh_db.table("species").count_where("species = 'Oak'") == 1
        fresh_db.table("species").insert({"id": 50, "species": "Extra"})
        fresh_db.table("audit").insert({"was": original})
        raise error

    def cancel():
        before = snapshot(fresh_db), pragmas(fresh_db)
        with pytest.raises(Cancel) as raised:
            trees.extract("species", before_swap=callback)
        assert raised.value is error
        assert (snapshot(fresh_db), pragmas(fresh_db)) == before

    if outer:
        with fresh_db.atomic():
            trees.insert({"id": 9, "species": "Pine"})
            cancel()
            assert fresh_db.conn.in_transaction
        assert trees.get(9)["species"] == "Pine"
    else:
        cancel()
    assert not fresh_db.conn.in_transaction
    trees.extract("species")
    assert "species_id" in trees.columns_dict


@pytest.mark.parametrize(
    "kwargs",
    [
        {"columns": "species", "table": "owner"},  # defaults to owner_id
        {"columns": "species", "fk_column": "height"},
        {"columns": "species", "fk_column": "HEIGHT"},
        {"columns": "species", "fk_column": "Owner_ID"},
        {"columns": ["species", "height"], "fk_column": "id"},
    ],
)
@pytest.mark.parametrize("with_callback", [False, True])
def test_extract_refuses_to_overwrite_a_kept_column(fresh_db, trees, kwargs, with_callback):
    before = snapshot(fresh_db)
    if not isinstance(kwargs["columns"], str):
        trees_indexes = [index.name for index in trees.indexes]
        for name in trees_indexes:
            fresh_db.execute(f'drop index "{name}"')
        before = snapshot(fresh_db)
    calls = []
    extra = {"before_swap": lambda *args: calls.append(args)} if with_callback else {}
    with pytest.raises(AlterError):
        trees.extract(**kwargs, **extra)
    assert calls == []
    assert snapshot(fresh_db) == before
    assert not fresh_db.conn.in_transaction


@pytest.mark.parametrize("fk_column", ["species", "SPECIES"])
def test_extract_can_reuse_the_extracted_columns_name(fresh_db, trees, fk_column):
    calls = []

    def callback(original, replacement):
        calls.append(original)
        assert fresh_db.table(original).get(1)["species"] == "Oak"
        assert fresh_db.table("species").get(fresh_db.table(replacement).get(1)[fk_column])["species"] == "Oak"

    trees.extract("species", fk_column=fk_column, before_swap=callback)
    assert calls == ["trees"]
    assert list(trees.columns_dict) == ["id", fk_column, "height", "owner_id"]
    assert ForeignKey("trees", fk_column, "species", "id") in trees.foreign_keys


def test_cli_extract_reports_the_name_clash(tmp_path):
    path = str(tmp_path / "trees.db")
    db = Database(path)
    db.table("trees").insert({"id": 1, "species": "Oak", "height": 10}, pk="id")
    db.close()
    result = CliRunner().invoke(cli.cli, ["extract", path, "trees", "species", "--fk-column", "height"])
    assert result.exit_code == 1
    assert isinstance(result.exception, SystemExit)
    assert "Error: " in result.output
    db = Database(path)
    assert db.table_names() == ["trees"]
    assert list(db.table("trees").rows) == [{"id": 1, "species": "Oak", "height": 10}]
    db.close()
    result = CliRunner().invoke(cli.cli, ["extract", path, "trees", "species"])
    assert result.exit_code == 0
