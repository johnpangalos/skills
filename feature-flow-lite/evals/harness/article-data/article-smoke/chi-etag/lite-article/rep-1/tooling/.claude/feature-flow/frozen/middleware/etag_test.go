package middleware

import (
	"bufio"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
)

// etagServer serves h behind ETag on every method at "/".
func etagServer(t *testing.T, h http.HandlerFunc) *httptest.Server {
	t.Helper()
	r := chi.NewRouter()
	r.Use(ETag)
	r.HandleFunc("/", h)
	ts := httptest.NewServer(r)
	t.Cleanup(ts.Close)
	return ts
}

func etagDo(t *testing.T, ts *httptest.Server, method, ifNoneMatch string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(method, ts.URL+"/", nil)
	if err != nil {
		t.Fatal(err)
	}
	if ifNoneMatch != "" {
		req.Header.Set("If-None-Match", ifNoneMatch)
	}
	resp, err := ts.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return resp, string(body)
}

func bodyHandler(body string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		io.WriteString(w, body)
	}
}

// isStrongETag reports whether v is a syntactically valid strong entity-tag.
func isStrongETag(v string) bool {
	if len(v) < 2 || v[0] != '"' || v[len(v)-1] != '"' {
		return false
	}
	for _, c := range []byte(v[1 : len(v)-1]) {
		if c == '"' || c < 0x21 || c == 0x7f {
			return false
		}
	}
	return true
}

func getETag(t *testing.T, body string) string {
	t.Helper()
	ts := etagServer(t, bodyHandler(body))
	resp, _ := etagDo(t, ts, "GET", "")
	return resp.Header.Get("ETag")
}

// AC1: GET 200 without a handler ETag gets a strong ETag computed from the body.
func TestETagGeneratedForGET(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, bodyHandler("hello world"))
	resp, body := etagDo(t, ts, "GET", "")
	if resp.StatusCode != 200 || body != "hello world" {
		t.Fatalf("got %d %q, want 200 %q", resp.StatusCode, body, "hello world")
	}
	etag := resp.Header.Get("ETag")
	if !isStrongETag(etag) {
		t.Fatalf("ETag = %q, want a strong entity-tag", etag)
	}
	if ct := resp.Header.Get("Content-Type"); ct != "text/plain" {
		t.Errorf("Content-Type = %q, want handler's text/plain", ct)
	}

	if again := getETag(t, "hello world"); again != etag {
		t.Errorf("same body gave ETag %q then %q", etag, again)
	}
	if other := getETag(t, "hello world!"); other == etag {
		t.Errorf("different bodies gave the same ETag %q", etag)
	}
	if empty := getETag(t, ""); !isStrongETag(empty) || empty == etag {
		t.Errorf("empty GET body ETag = %q", empty)
	}
}

// AC1: the ETag depends on the body bytes, not on how they were split into writes,
// and the whole of a large body is used.
func TestETagMultipleWritesAndLargeBody(t *testing.T) {
	t.Parallel()
	big := strings.Repeat("0123456789abcdef", 1<<16) // 1 MiB
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		for i := 0; i < len(big); i += 1000 {
			io.WriteString(w, big[i:min(i+1000, len(big))])
		}
	})
	resp, body := etagDo(t, ts, "GET", "")
	if body != big {
		t.Fatalf("body mismatch: got %d bytes, want %d", len(body), len(big))
	}
	if got, want := resp.Header.Get("ETag"), getETag(t, big); got != want || !isStrongETag(got) {
		t.Errorf("ETag over many writes = %q, one write = %q", got, want)
	}
	if changed := getETag(t, big[:len(big)-1]+"X"); changed == resp.Header.Get("ETag") {
		t.Errorf("changing the last byte of a large body kept ETag %q", changed)
	}
}

// AC2: HEAD gets the same ETag as GET when the handler writes the body (as most
// handlers do), and never an ETag computed from an empty body when it doesn't.
func TestETagHEAD(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, bodyHandler("hello world"))
	get, _ := etagDo(t, ts, "GET", "")
	head, body := etagDo(t, ts, "HEAD", "")
	if head.StatusCode != 200 || body != "" {
		t.Fatalf("HEAD got %d %q", head.StatusCode, body)
	}
	if head.Header.Get("ETag") != get.Header.Get("ETag") {
		t.Errorf("HEAD ETag %q != GET ETag %q", head.Header.Get("ETag"), get.Header.Get("ETag"))
	}
	if head.ContentLength != int64(len("hello world")) {
		t.Errorf("HEAD Content-Length = %d, want %d", head.ContentLength, len("hello world"))
	}

	silent := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "HEAD" {
			w.Header().Set("Content-Type", "text/plain")
			return
		}
		io.WriteString(w, "hello world")
	})
	head, _ = etagDo(t, silent, "HEAD", "")
	if head.StatusCode != 200 {
		t.Fatalf("HEAD status = %d", head.StatusCode)
	}
	if etag := head.Header.Get("ETag"); etag != "" {
		t.Errorf("HEAD without a body got ETag %q computed from an empty body", etag)
	}
}

// AC3: an ETag the handler set is kept as is.
func TestETagHandlerETagKept(t *testing.T) {
	t.Parallel()
	for _, set := range []string{`"v1"`, `W/"v1"`} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", set)
			io.WriteString(w, "hello")
		})
		for _, method := range []string{"GET", "HEAD"} {
			resp, _ := etagDo(t, ts, method, "")
			if got := resp.Header.Values("ETag"); len(got) != 1 || got[0] != set {
				t.Errorf("%s: ETag = %q, want [%q]", method, got, set)
			}
		}
	}
}

// AC4: a matching If-None-Match gets 304 with no body, for generated and handler ETags.
func TestETagNotModified(t *testing.T) {
	t.Parallel()
	gen := etagServer(t, bodyHandler("hello world"))
	first, _ := etagDo(t, gen, "GET", "")
	etag := first.Header.Get("ETag")

	own := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", `"v1"`)
		w.Header().Set("Cache-Control", "max-age=60")
		w.Header().Set("Content-Type", "text/plain")
		io.WriteString(w, "hello world")
	})

	cases := []struct {
		name, method, inm, want string
		ts                      *httptest.Server
	}{
		{"generated GET", "GET", etag, etag, gen},
		{"generated HEAD", "HEAD", etag, etag, gen},
		{"handler GET", "GET", `"v1"`, `"v1"`, own},
		{"handler HEAD", "HEAD", `"v1"`, `"v1"`, own},
	}
	for _, c := range cases {
		resp, body := etagDo(t, c.ts, c.method, c.inm)
		if resp.StatusCode != http.StatusNotModified {
			t.Errorf("%s: status %d, want 304", c.name, resp.StatusCode)
			continue
		}
		if body != "" {
			t.Errorf("%s: 304 with body %q", c.name, body)
		}
		if got := resp.Header.Get("ETag"); got != c.want {
			t.Errorf("%s: 304 ETag = %q, want %q", c.name, got, c.want)
		}
		if ct := resp.Header.Get("Content-Type"); ct != "" {
			t.Errorf("%s: 304 carries Content-Type %q", c.name, ct)
		}
	}
	resp, _ := etagDo(t, own, "GET", `"v1"`)
	if cc := resp.Header.Get("Cache-Control"); cc != "max-age=60" {
		t.Errorf("304 dropped Cache-Control: %q", cc)
	}
}

// AC5: If-None-Match matching follows RFC 9110: weak comparison, lists, and "*".
func TestETagIfNoneMatchMatching(t *testing.T) {
	t.Parallel()
	cases := []struct {
		handlerETag string
		inm         string
		want        int
	}{
		{`"abc"`, `"abc"`, 304},
		{`"abc"`, `W/"abc"`, 304},
		{`W/"abc"`, `"abc"`, 304},
		{`W/"abc"`, `W/"abc"`, 304},
		{`"abc"`, `"xyz", "abc"`, 304},
		{`"abc"`, `"xyz",W/"abc"`, 304},
		{`"abc"`, " \t\"xyz\" ,\t \"abc\" ", 304},
		{`"abc"`, `,,"abc"`, 304},
		{`"abc"`, `*`, 304},
		{`"a,b"`, `"a,b"`, 304},
		{`"a,b"`, `"a", "b"`, 200},
		{`"abc"`, `"xyz"`, 200},
		{`"abc"`, `"xyz", "ABC"`, 200},
		{`"abc"`, `"abc`, 200},
		{`"abc"`, `abc`, 200},
		{`"abc"`, `W/abc`, 200},
		{`"abc"`, `W/`, 200},
		{`"abc"`, `""`, 200},
		{`"abc"`, `W/"abc "`, 200},
		{`"abc"`, `"*"`, 200},
		{`""`, `""`, 304},
	}
	for _, c := range cases {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", c.handlerETag)
			io.WriteString(w, "body")
		})
		resp, body := etagDo(t, ts, "GET", c.inm)
		if resp.StatusCode != c.want {
			t.Errorf("ETag %s, If-None-Match %q: status %d, want %d", c.handlerETag, c.inm, resp.StatusCode, c.want)
		}
		if c.want == 200 && body != "body" {
			t.Errorf("ETag %s, If-None-Match %q: body %q", c.handlerETag, c.inm, body)
		}
	}

	// "*" also matches a generated ETag.
	ts := etagServer(t, bodyHandler("hi"))
	if resp, _ := etagDo(t, ts, "GET", "*"); resp.StatusCode != 304 {
		t.Errorf("If-None-Match * with generated ETag: status %d, want 304", resp.StatusCode)
	}
}

// AC6: other methods pass through unchanged: no ETag, no 304, writes stream as usual.
func TestETagOtherMethodsPassThrough(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, bodyHandler("created"))
	for _, method := range []string{"POST", "PUT", "PATCH", "DELETE", "OPTIONS"} {
		resp, body := etagDo(t, ts, method, "*")
		if resp.StatusCode != 200 || body != "created" {
			t.Errorf("%s: got %d %q, want 200 %q", method, resp.StatusCode, body, "created")
		}
		if etag := resp.Header.Get("ETag"); etag != "" {
			t.Errorf("%s: got ETag %q", method, etag)
		}
	}

	own := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", `"v1"`)
		io.WriteString(w, "x")
	})
	if resp, _ := etagDo(t, own, "POST", `"v1"`); resp.StatusCode != 200 || resp.Header.Get("ETag") != `"v1"` {
		t.Errorf("POST with matching If-None-Match: %d %q", resp.StatusCode, resp.Header.Get("ETag"))
	}
}

// AC7: non-200 responses pass through unchanged, even with a matching If-None-Match.
func TestETagNon200PassThrough(t *testing.T) {
	t.Parallel()
	for _, code := range []int{201, 204, 206, 301, 404, 500} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("X-Code", "yes")
			if r.URL.Query().Get("own") != "" {
				w.Header().Set("ETag", `"v1"`)
			}
			w.WriteHeader(code)
			if code != 204 {
				io.WriteString(w, "payload")
			}
		})
		want := "payload"
		if code == 204 {
			want = ""
		}
		for _, inm := range []string{"", "*"} {
			resp, body := etagDo(t, ts, "GET", inm)
			if resp.StatusCode != code || body != want || resp.Header.Get("X-Code") != "yes" {
				t.Errorf("%d (If-None-Match %q): got %d %q", code, inm, resp.StatusCode, body)
			}
			if etag := resp.Header.Get("ETag"); etag != "" {
				t.Errorf("%d: got generated ETag %q", code, etag)
			}
		}
		req, _ := http.NewRequest("GET", ts.URL+"/?own=1", nil)
		req.Header.Set("If-None-Match", `"v1"`)
		resp, err := ts.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != code || resp.Header.Get("ETag") != `"v1"` {
			t.Errorf("%d with own matching ETag: got %d %q", code, resp.StatusCode, resp.Header.Get("ETag"))
		}
	}
}

// flushProbe serves a handler that writes, flushes, then waits for release before
// finishing, and reports whether the client saw the response before release.
func flushProbe(t *testing.T, method string, status int) (early bool) {
	t.Helper()
	release := make(chan struct{})
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(status)
		io.WriteString(w, "first ")
		w.(http.Flusher).Flush()
		select {
		case <-release:
		case <-time.After(5 * time.Second):
		}
		io.WriteString(w, "second")
	})
	got := make(chan struct{})
	go func() {
		req, _ := http.NewRequest(method, ts.URL+"/", nil)
		resp, err := ts.Client().Do(req)
		if err == nil {
			close(got)
			io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
		}
	}()
	select {
	case <-got:
		early = true
	case <-time.After(300 * time.Millisecond):
	}
	close(release)
	if !early {
		<-got
	}
	return early
}

// AC8: Flush on a buffered GET 200 doesn't send anything early (the ETag isn't known
// yet), while Flush still streams for other methods and non-200 statuses.
func TestETagFlush(t *testing.T) {
	t.Parallel()
	if flushProbe(t, "GET", 200) {
		t.Error("GET 200: Flush sent the response before the handler finished")
	}
	if !flushProbe(t, "POST", 200) {
		t.Error("POST: Flush did not reach the client")
	}
	if !flushProbe(t, "GET", 500) {
		t.Error("GET 500: Flush did not reach the client")
	}
}

// AC8: Hijack is forwarded so connection upgrades (e.g. WebSocket over GET) still work.
func TestETagHijack(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		conn, rw, err := w.(http.Hijacker).Hijack()
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer conn.Close()
		rw.WriteString("HTTP/1.1 101 Switching Protocols\r\nUpgrade: test\r\nConnection: Upgrade\r\n\r\nhijacked")
		rw.Flush()
	})
	conn, err := net.Dial("tcp", ts.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	io.WriteString(conn, "GET / HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n")
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	br := bufio.NewReader(conn)
	resp, err := http.ReadResponse(br, nil)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != 101 {
		t.Fatalf("status %d, want 101", resp.StatusCode)
	}
	rest, _ := io.ReadAll(br)
	if string(rest) != "hijacked" {
		t.Errorf("after upgrade got %q", rest)
	}
}

// Hostile: an informational 103 before the real 200 doesn't stop buffering or ETag.
func TestETagInformationalThen200(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Link", "</style.css>; rel=preload")
		w.WriteHeader(http.StatusEarlyHints)
		w.WriteHeader(http.StatusOK)
		io.WriteString(w, "hello world")
	})
	resp, body := etagDo(t, ts, "GET", "")
	if resp.StatusCode != 200 || body != "hello world" {
		t.Fatalf("got %d %q", resp.StatusCode, body)
	}
	if got, want := resp.Header.Get("ETag"), getETag(t, "hello world"); got != want {
		t.Errorf("ETag after 103 = %q, want %q", got, want)
	}
}

// The handler sees its own header map, so headers set via Header() before the first
// write behave as without the middleware, and http.ResponseController works.
func TestETagResponseController(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		rc := http.NewResponseController(w)
		if err := rc.SetWriteDeadline(time.Now().Add(time.Minute)); err != nil {
			http.Error(w, "deadline: "+err.Error(), 500)
			return
		}
		io.WriteString(w, "ok")
		if err := rc.Flush(); err != nil {
			http.Error(w, "flush: "+err.Error(), 500)
		}
	})
	resp, body := etagDo(t, ts, "GET", "")
	if resp.StatusCode != 200 || body != "ok" || resp.Header.Get("ETag") == "" {
		t.Errorf("got %d %q ETag %q", resp.StatusCode, body, resp.Header.Get("ETag"))
	}
}
