// Hidden test: SearcherBuilder::max_bytes holds for every way to give the searcher its input
use grep_matcher::{Match, Matcher, NoCaptures, NoError};
use grep_searcher::{Searcher, SearcherBuilder, Sink, SinkMatch};

struct Foo;

impl Matcher for Foo {
    type Captures = NoCaptures;
    type Error = NoError;
    fn find_at(&self, hay: &[u8], at: usize) -> Result<Option<Match>, NoError> {
        Ok(hay[at..].windows(3).position(|w| w == b"foo").map(|i| Match::new(at + i, at + i + 3)))
    }
    fn new_captures(&self) -> Result<NoCaptures, NoError> {
        Ok(NoCaptures::new())
    }
}

struct Count(usize);

impl Sink for &mut Count {
    type Error = std::io::Error;
    fn matched(&mut self, _: &Searcher, m: &SinkMatch<'_>) -> Result<bool, std::io::Error> {
        self.0 += m.lines().count(); // a multi-line search reports adjacent lines as one match
        Ok(true)
    }
}

#[test]
fn every_input() {
    let data = b"foo\nfoo\nfoo\nfoo\n";
    let path = std::env::temp_dir().join(format!("max-bytes-hidden-{}", std::process::id()));
    std::fs::write(&path, data).unwrap();
    for multi_line in [false, true] {
        for (limit, want) in [(None, 4), (Some(0), 0), (Some(2), 0), (Some(3), 1), (Some(8), 2), (Some(1000), 4)] {
            let mut s = SearcherBuilder::new().multi_line(multi_line).max_bytes(limit).build();
            let mut n = Count(0);
            s.search_slice(Foo, data, &mut n).unwrap();
            assert_eq!(n.0, want, "search_slice, limit {limit:?}, multi_line {multi_line}");
            let mut n = Count(0);
            s.search_reader(Foo, &data[..], &mut n).unwrap();
            assert_eq!(n.0, want, "search_reader, limit {limit:?}, multi_line {multi_line}");
            let mut n = Count(0);
            s.search_path(Foo, &path, &mut n).unwrap();
            assert_eq!(n.0, want, "search_path, limit {limit:?}, multi_line {multi_line}");
        }
    }
    let _ = std::fs::remove_file(&path);
}
