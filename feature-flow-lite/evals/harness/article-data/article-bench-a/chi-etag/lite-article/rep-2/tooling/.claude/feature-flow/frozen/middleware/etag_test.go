package middleware

import (
	"bufio"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
)

// etagServer serves h behind ETag on a chi router at "/" for every method.
func etagServer(t *testing.T, h http.HandlerFunc) *httptest.Server {
	t.Helper()
	r := chi.NewRouter()
	r.Use(ETag)
	r.HandleFunc("/", h)
	ts := httptest.NewServer(r)
	t.Cleanup(ts.Close)
	return ts
}

func etagDo(t *testing.T, ts *httptest.Server, method string, inm ...string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(method, ts.URL+"/", nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, v := range inm {
		req.Header.Add("If-None-Match", v)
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
		w.Write([]byte(body))
	}
}

func isStrongETag(s string) bool {
	return len(s) >= 2 && s[0] == '"' && s[len(s)-1] == '"' && !strings.Contains(s[1:len(s)-1], `"`)
}

func TestETagSetsStrongETagFromBody(t *testing.T) {
	ts1 := etagServer(t, bodyHandler("hello"))
	ts2 := etagServer(t, bodyHandler("hello"))
	ts3 := etagServer(t, bodyHandler("hellp"))

	resp, body := etagDo(t, ts1, "GET")
	if resp.StatusCode != 200 || body != "hello" {
		t.Fatalf("got %d %q, want 200 %q", resp.StatusCode, body, "hello")
	}
	tag := resp.Header.Get("ETag")
	if !isStrongETag(tag) {
		t.Fatalf("ETag %q is not a strong entity-tag", tag)
	}
	if resp.Header.Get("Content-Type") != "text/plain" {
		t.Fatalf("Content-Type = %q", resp.Header.Get("Content-Type"))
	}

	resp2, _ := etagDo(t, ts2, "GET")
	if got := resp2.Header.Get("ETag"); got != tag {
		t.Fatalf("same body gave different ETags: %q vs %q", tag, got)
	}
	resp3, _ := etagDo(t, ts3, "GET")
	if got := resp3.Header.Get("ETag"); got == tag || !isStrongETag(got) {
		t.Fatalf("different body gave ETag %q (first was %q)", got, tag)
	}
}

func TestETagLargeBodyAcrossWrites(t *testing.T) {
	chunk := strings.Repeat("x", 4096)
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		for i := 0; i < 256; i++ { // 1 MiB in many writes
			io.WriteString(w, chunk)
		}
	})
	resp, body := etagDo(t, ts, "GET")
	if resp.StatusCode != 200 || len(body) != 256*4096 {
		t.Fatalf("got %d with %d bytes", resp.StatusCode, len(body))
	}
	tag := resp.Header.Get("ETag")
	if !isStrongETag(tag) {
		t.Fatalf("ETag %q", tag)
	}
	resp, body = etagDo(t, ts, "GET", tag)
	if resp.StatusCode != 304 || body != "" {
		t.Fatalf("revalidation got %d with %d bytes, want 304 empty", resp.StatusCode, len(body))
	}
}

func TestETagEmptyGetBody(t *testing.T) {
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {})
	resp, body := etagDo(t, ts, "GET")
	if resp.StatusCode != 200 || body != "" {
		t.Fatalf("got %d %q", resp.StatusCode, body)
	}
	tag := resp.Header.Get("ETag")
	if !isStrongETag(tag) {
		t.Fatalf("empty 200 GET body should still get a strong ETag, got %q", tag)
	}
	if resp, _ := etagDo(t, ts, "GET", tag); resp.StatusCode != 304 {
		t.Fatalf("got %d, want 304", resp.StatusCode)
	}
}

func TestETagHead(t *testing.T) {
	ts := etagServer(t, bodyHandler("hello"))
	get, _ := etagDo(t, ts, "GET")
	tag := get.Header.Get("ETag")

	head, body := etagDo(t, ts, "HEAD")
	if head.StatusCode != 200 || body != "" {
		t.Fatalf("HEAD got %d %q", head.StatusCode, body)
	}
	if got := head.Header.Get("ETag"); got != tag {
		t.Fatalf("HEAD ETag %q, GET ETag %q", got, tag)
	}
	head, body = etagDo(t, ts, "HEAD", tag)
	if head.StatusCode != 304 || body != "" {
		t.Fatalf("conditional HEAD got %d %q, want 304", head.StatusCode, body)
	}
}

func TestETagHeadWithoutBodyGetsNoComputedETag(t *testing.T) {
	// Handlers such as http.ServeContent write no body for HEAD. An ETag computed
	// from that empty buffer would not match the GET representation.
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "5")
		if r.Method != "HEAD" {
			io.WriteString(w, "hello")
		}
	})
	get, _ := etagDo(t, ts, "GET")
	head, _ := etagDo(t, ts, "HEAD")
	if got := head.Header.Get("ETag"); got != "" {
		t.Fatalf("HEAD with no body got ETag %q (GET has %q)", got, get.Header.Get("ETag"))
	}
	if head.StatusCode != 200 {
		t.Fatalf("HEAD status %d", head.StatusCode)
	}
	if head, _ := etagDo(t, ts, "HEAD", get.Header.Get("ETag")); head.StatusCode != 200 {
		t.Fatalf("HEAD without validator matched If-None-Match: %d", head.StatusCode)
	}
}

func TestETagKeepsHandlerETag(t *testing.T) {
	for _, tag := range []string{`"v1"`, `W/"v1"`} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", tag)
			io.WriteString(w, "hello")
		})
		resp, body := etagDo(t, ts, "GET")
		if resp.StatusCode != 200 || body != "hello" || resp.Header.Get("ETag") != tag {
			t.Fatalf("got %d %q ETag %q, want 200 hello %s", resp.StatusCode, body, resp.Header.Get("ETag"), tag)
		}
		if vs := resp.Header.Values("ETag"); len(vs) != 1 {
			t.Fatalf("ETag values %q", vs)
		}
		for _, inm := range []string{`"v1"`, `W/"v1"`} {
			resp, body = etagDo(t, ts, "GET", inm)
			if resp.StatusCode != 304 || body != "" || resp.Header.Get("ETag") != tag {
				t.Fatalf("handler ETag %s, If-None-Match %s: got %d %q ETag %q", tag, inm, resp.StatusCode, body, resp.Header.Get("ETag"))
			}
		}
	}
}

func TestETagNotModifiedHeaders(t *testing.T) {
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Type", "text/html")
		h.Set("Content-Encoding", "identity")
		h.Set("Last-Modified", "Wed, 21 Oct 2015 07:28:00 GMT")
		h.Set("Cache-Control", "max-age=60")
		h.Set("Vary", "Accept")
		h.Set("Expires", "Wed, 21 Oct 2035 07:28:00 GMT")
		h.Set("ETag", `"abc"`)
		io.WriteString(w, "<p>hi</p>")
	})
	resp, body := etagDo(t, ts, "GET", `"abc"`)
	if resp.StatusCode != 304 || body != "" {
		t.Fatalf("got %d %q", resp.StatusCode, body)
	}
	for _, k := range []string{"Content-Type", "Content-Encoding", "Last-Modified"} {
		if v := resp.Header.Get(k); v != "" {
			t.Errorf("304 carries %s: %q", k, v)
		}
	}
	if cl := resp.Header.Get("Content-Length"); cl != "" && cl != "0" {
		t.Errorf("304 carries Content-Length %q", cl)
	}
	for k, want := range map[string]string{"ETag": `"abc"`, "Cache-Control": "max-age=60", "Vary": "Accept", "Expires": "Wed, 21 Oct 2035 07:28:00 GMT"} {
		if got := resp.Header.Get(k); got != want {
			t.Errorf("304 %s = %q, want %q", k, got, want)
		}
	}
}

func TestETagIfNoneMatchComparison(t *testing.T) {
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", `"a,b"`)
		io.WriteString(w, "hello")
	})
	cases := []struct {
		inm  []string
		want int
	}{
		{[]string{`"a,b"`}, 304},
		{[]string{`W/"a,b"`}, 304},
		{[]string{`*`}, 304},
		{[]string{` * `}, 304},
		{[]string{`"x", "a,b"`}, 304},
		{[]string{`"x",W/"a,b"`}, 304},
		{[]string{`"x"`, `"a,b"`}, 304}, // list split over header lines
		{[]string{`,, "a,b" ,`}, 304},   // empty list members are allowed
		{[]string{``}, 200},
		{[]string{`"a"`}, 200},
		{[]string{`"b"`}, 200},
		{[]string{`"a,b`}, 200},
		{[]string{`a,b`}, 200},
		{[]string{`"A,B"`}, 200},
		{[]string{`W/`}, 200},
		{[]string{`w/"a,b"`}, 200},
		{[]string{`"x", *`}, 200}, // "*" is only valid alone
		{[]string{`garbage "a,b"`}, 200},
		{[]string{strings.Repeat(`"x", `, 10000) + `"y"`}, 200},
	}
	for _, c := range cases {
		resp, body := etagDo(t, ts, "GET", c.inm...)
		if resp.StatusCode != c.want {
			t.Errorf("If-None-Match %q: got %d, want %d", c.inm, resp.StatusCode, c.want)
		}
		if c.want == 200 && body != "hello" {
			t.Errorf("If-None-Match %q: body %q", c.inm, body)
		}
	}
}

func TestETagWeakHandlerETagMatchesStrongRequest(t *testing.T) {
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", `W/"x"`)
		io.WriteString(w, "hello")
	})
	if resp, _ := etagDo(t, ts, "GET", `"y", "x"`); resp.StatusCode != 304 {
		t.Fatalf("got %d, want 304", resp.StatusCode)
	}
}

func TestETagOtherMethodsPassThrough(t *testing.T) {
	for _, method := range []string{"POST", "PUT", "PATCH", "DELETE", "OPTIONS"} {
		ts := etagServer(t, bodyHandler("hello"))
		resp, body := etagDo(t, ts, method, "*")
		if resp.StatusCode != 200 || body != "hello" {
			t.Errorf("%s: got %d %q", method, resp.StatusCode, body)
		}
		if tag := resp.Header.Get("ETag"); tag != "" {
			t.Errorf("%s: got ETag %q", method, tag)
		}
	}
}

func TestETagOtherMethodsAreNotBuffered(t *testing.T) {
	release := make(chan struct{})
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, "first\n")
		w.(http.Flusher).Flush()
		<-release
		io.WriteString(w, "second\n")
	})
	defer close(release)
	req, _ := http.NewRequest("POST", ts.URL+"/", nil)
	resp, err := ts.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	line, err := readLineWithin(resp.Body, 2*time.Second)
	if err != nil || line != "first\n" {
		t.Fatalf("POST flush did not reach the client: %q %v", line, err)
	}
}

func readLineWithin(r io.Reader, d time.Duration) (string, error) {
	type res struct {
		s   string
		err error
	}
	ch := make(chan res, 1)
	go func() {
		s, err := bufio.NewReader(r).ReadString('\n')
		ch <- res{s, err}
	}()
	select {
	case x := <-ch:
		return x.s, x.err
	case <-time.After(d):
		return "", fmt.Errorf("timed out")
	}
}

func TestETagNon200PassThrough(t *testing.T) {
	for _, code := range []int{201, 204, 206, 301, 304, 400, 404, 412, 500} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("X-Test", "kept")
			w.Header().Set("ETag", `"h"`)
			w.WriteHeader(code)
			io.WriteString(w, "body")
		})
		wantBody := "body"
		if code == 204 || code == 304 {
			wantBody = ""
		}
		resp, body := etagDo(t, ts, "GET", `"h"`)
		if resp.StatusCode != code || body != wantBody {
			t.Errorf("%d: got %d %q", code, resp.StatusCode, body)
		}
		if resp.Header.Get("X-Test") != "kept" || resp.Header.Get("ETag") != `"h"` {
			t.Errorf("%d: headers changed: %v", code, resp.Header)
		}
	}
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "nope", 404)
	})
	resp, body := etagDo(t, ts, "GET")
	if resp.StatusCode != 404 || body != "nope\n" || resp.Header.Get("ETag") != "" {
		t.Errorf("404 without ETag: got %d %q ETag %q", resp.StatusCode, body, resp.Header.Get("ETag"))
	}
}

func TestETagWriterBehavesLikeNetHTTP(t *testing.T) {
	t.Run("first WriteHeader wins", func(t *testing.T) {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(404)
			w.WriteHeader(200)
			io.WriteString(w, "x")
		})
		if resp, _ := etagDo(t, ts, "GET"); resp.StatusCode != 404 || resp.Header.Get("ETag") != "" {
			t.Fatalf("got %d ETag %q", resp.StatusCode, resp.Header.Get("ETag"))
		}
	})
	t.Run("headers set after WriteHeader are not sent", func(t *testing.T) {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(200)
			w.Header().Set("X-Late", "1")
			w.Header().Set("ETag", `"late"`)
			io.WriteString(w, "x")
		})
		resp, _ := etagDo(t, ts, "GET")
		if resp.Header.Get("X-Late") != "" || resp.Header.Get("ETag") == `"late"` {
			t.Fatalf("late headers leaked: %v", resp.Header)
		}
		if !isStrongETag(resp.Header.Get("ETag")) {
			t.Fatalf("ETag %q", resp.Header.Get("ETag"))
		}
	})
	t.Run("1xx informational then 200", func(t *testing.T) {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Link", "</a.css>; rel=preload")
			w.WriteHeader(103)
			io.WriteString(w, "hello")
		})
		resp, body := etagDo(t, ts, "GET")
		if resp.StatusCode != 200 || body != "hello" || !isStrongETag(resp.Header.Get("ETag")) {
			t.Fatalf("got %d %q ETag %q", resp.StatusCode, body, resp.Header.Get("ETag"))
		}
	})
	t.Run("trailers are sent", func(t *testing.T) {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Trailer", "X-Sum")
			io.WriteString(w, "hello")
			w.Header().Set("X-Sum", "42")
		})
		resp, body := etagDo(t, ts, "GET")
		if resp.StatusCode != 200 || body != "hello" || resp.Trailer.Get("X-Sum") != "42" {
			t.Fatalf("got %d %q trailer %v", resp.StatusCode, body, resp.Trailer)
		}
	})
}

func TestETagFlushDoesNotSendEarly(t *testing.T) {
	release := make(chan struct{})
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, "first\n")
		if f, ok := w.(http.Flusher); ok {
			f.Flush()
		}
		if err := http.NewResponseController(w).Flush(); err != nil {
			t.Errorf("ResponseController.Flush: %v", err)
		}
		<-release
		io.WriteString(w, "second\n")
	})
	req, _ := http.NewRequest("GET", ts.URL+"/", nil)
	done := make(chan *http.Response, 1)
	go func() {
		resp, err := ts.Client().Do(req)
		if err != nil {
			t.Error(err)
			close(done)
			return
		}
		done <- resp
	}()
	select {
	case <-done:
		close(release)
		t.Fatal("response headers arrived before the handler returned")
	case <-time.After(200 * time.Millisecond):
	}
	close(release)
	resp := <-done
	if resp == nil {
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if string(body) != "first\nsecond\n" || !isStrongETag(resp.Header.Get("ETag")) {
		t.Fatalf("got %q ETag %q", body, resp.Header.Get("ETag"))
	}
}

func TestETagHijackIsForwarded(t *testing.T) {
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		conn, bufrw, err := http.NewResponseController(w).Hijack()
		if err != nil {
			t.Errorf("Hijack: %v", err)
			return
		}
		defer conn.Close()
		bufrw.WriteString("HTTP/1.1 101 Switching Protocols\r\nUpgrade: test\r\nConnection: Upgrade\r\n\r\n")
		bufrw.Flush()
	})
	resp, _ := etagDo(t, ts, "GET")
	if resp.StatusCode != 101 {
		t.Fatalf("got %d, want 101 from hijacked connection", resp.StatusCode)
	}

	// Without a Hijacker underneath, Hijack reports an error.
	rec := httptest.NewRecorder()
	var hijackErr error
	ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _, hijackErr = http.NewResponseController(w).Hijack()
	})).ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	if hijackErr == nil {
		t.Fatal("Hijack on a non-hijackable writer returned no error")
	}
}

func TestETagPanicWritesNothing(t *testing.T) {
	r := chi.NewRouter()
	r.Use(Recoverer)
	r.Use(ETag)
	r.Get("/", func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, "partial")
		panic("boom")
	})
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	if rec.Code != 500 || strings.Contains(rec.Body.String(), "partial") || rec.Header().Get("ETag") != "" {
		t.Fatalf("got %d %q ETag %q", rec.Code, rec.Body.String(), rec.Header().Get("ETag"))
	}
}
