package middleware

import (
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

var strongETag = regexp.MustCompile(`^"[\x21\x23-\x7e]+"$`)

// etagServer serves h behind the ETag middleware on a real server, the way users run it.
func etagServer(t *testing.T, h http.HandlerFunc) *httptest.Server {
	t.Helper()
	r := chi.NewRouter()
	r.Use(ETag)
	r.HandleFunc("/*", h)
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
	resp, err := http.DefaultClient.Do(req)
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

func textHandler(body string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.Header().Set("Cache-Control", "max-age=60")
		w.Write([]byte(body))
	}
}

func TestETagSetsStrongETagOnGET(t *testing.T) {
	t.Parallel()
	tsA := etagServer(t, textHandler("hello"))
	tsB := etagServer(t, textHandler("world"))

	resp, body := etagDo(t, tsA, http.MethodGet)
	etag := resp.Header.Get("ETag")
	if resp.StatusCode != 200 || body != "hello" {
		t.Fatalf("got %d %q, want 200 \"hello\"", resp.StatusCode, body)
	}
	if !strongETag.MatchString(etag) {
		t.Fatalf("ETag %q is not a strong entity tag", etag)
	}
	if got := resp.Header.Get("Content-Type"); got != "text/plain" {
		t.Errorf("Content-Type = %q, want text/plain", got)
	}
	if resp2, _ := etagDo(t, tsA, http.MethodGet); resp2.Header.Get("ETag") != etag {
		t.Errorf("same body gave ETags %q and %q", etag, resp2.Header.Get("ETag"))
	}
	if respB, _ := etagDo(t, tsB, http.MethodGet); respB.Header.Get("ETag") == etag {
		t.Errorf("different bodies gave the same ETag %q", etag)
	}
}

func TestETagBodyWrittenInSeveralWrites(t *testing.T) {
	t.Parallel()
	one := etagServer(t, textHandler("hello world"))
	many := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusOK)
		io.WriteString(w, "hello")
		io.WriteString(w, " ")
		io.WriteString(w, "world")
	})
	r1, _ := etagDo(t, one, http.MethodGet)
	r2, body := etagDo(t, many, http.MethodGet)
	if body != "hello world" {
		t.Fatalf("body = %q", body)
	}
	if r1.Header.Get("ETag") == "" || r1.Header.Get("ETag") != r2.Header.Get("ETag") {
		t.Errorf("ETags differ: %q vs %q", r1.Header.Get("ETag"), r2.Header.Get("ETag"))
	}
}

func TestETagEmptyGETBody(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {})
	resp, body := etagDo(t, ts, http.MethodGet)
	if resp.StatusCode != 200 || body != "" {
		t.Fatalf("got %d %q", resp.StatusCode, body)
	}
	etag := resp.Header.Get("ETag")
	if !strongETag.MatchString(etag) {
		t.Fatalf("ETag %q is not a strong entity tag", etag)
	}
	if resp, _ := etagDo(t, ts, http.MethodGet, etag); resp.StatusCode != http.StatusNotModified {
		t.Errorf("If-None-Match %s: status %d, want 304", etag, resp.StatusCode)
	}
}

func TestETagHEAD(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, textHandler("hello"))
	get, _ := etagDo(t, ts, http.MethodGet)
	head, body := etagDo(t, ts, http.MethodHead)
	if head.StatusCode != 200 || body != "" {
		t.Fatalf("HEAD got %d %q", head.StatusCode, body)
	}
	if head.Header.Get("ETag") != get.Header.Get("ETag") {
		t.Errorf("HEAD ETag %q != GET ETag %q", head.Header.Get("ETag"), get.Header.Get("ETag"))
	}
	if resp, _ := etagDo(t, ts, http.MethodHead, get.Header.Get("ETag")); resp.StatusCode != http.StatusNotModified {
		t.Errorf("conditional HEAD: status %d, want 304", resp.StatusCode)
	}
}

// A HEAD handler that writes no body (as http.ServeContent does) must not get a
// validator computed from the empty body: it would not match the GET's.
func TestETagHEADWithoutBodyGetsNoComputedETag(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		if r.Method != http.MethodHead {
			io.WriteString(w, "hello")
		}
	})
	head, _ := etagDo(t, ts, http.MethodHead)
	if head.StatusCode != 200 {
		t.Fatalf("status %d", head.StatusCode)
	}
	if etag := head.Header.Get("ETag"); etag != "" {
		t.Errorf("HEAD with empty body got ETag %q", etag)
	}
	// "*" matches any current representation, validator or not.
	if resp, _ := etagDo(t, ts, http.MethodHead, "*"); resp.StatusCode != http.StatusNotModified {
		t.Errorf("HEAD If-None-Match *: status %d, want 304", resp.StatusCode)
	}
}

func TestETagKeepsHandlerETag(t *testing.T) {
	t.Parallel()
	for _, etag := range []string{`"v1"`, `W/"v1"`} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", etag)
			io.WriteString(w, "hello")
		})
		resp, body := etagDo(t, ts, http.MethodGet)
		if resp.StatusCode != 200 || body != "hello" {
			t.Fatalf("got %d %q", resp.StatusCode, body)
		}
		if got := resp.Header.Values("ETag"); len(got) != 1 || got[0] != etag {
			t.Errorf("ETag = %q, want [%s]", got, etag)
		}
	}
}

func TestETagNotModified(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, textHandler("hello"))
	first, _ := etagDo(t, ts, http.MethodGet)
	etag := first.Header.Get("ETag")
	opaque := strings.Trim(etag, `"`)

	tests := []struct {
		name string
		inm  []string
	}{
		{"exact", []string{etag}},
		{"weak request tag", []string{"W/" + etag}},
		{"star", []string{"*"}},
		{"in a list", []string{`"nope", ` + etag + `, "other"`}},
		{"list without spaces", []string{`"nope",` + etag}},
		{"tabs and spaces", []string{"\t \"nope\" ,\t" + etag + " "}},
		{"empty list members", []string{`, ,"nope",,` + etag}},
		{"in a second header line", []string{`"nope"`, etag}},
		{"after a quoted comma", []string{`"a,b", ` + etag}},
		{"weak in list", []string{`W/"nope", W/"` + opaque + `"`}},
	}
	for _, tt := range tests {
		resp, body := etagDo(t, ts, http.MethodGet, tt.inm...)
		if resp.StatusCode != http.StatusNotModified {
			t.Errorf("%s: If-None-Match %q: status %d, want 304", tt.name, tt.inm, resp.StatusCode)
			continue
		}
		if body != "" {
			t.Errorf("%s: 304 with body %q", tt.name, body)
		}
		if got := resp.Header.Get("ETag"); got != etag {
			t.Errorf("%s: 304 ETag = %q, want %q", tt.name, got, etag)
		}
		if got := resp.Header.Get("Cache-Control"); got != "max-age=60" {
			t.Errorf("%s: 304 Cache-Control = %q, want max-age=60", tt.name, got)
		}
		if got := resp.Header.Get("Content-Type"); got != "" {
			t.Errorf("%s: 304 Content-Type = %q, want none", tt.name, got)
		}
	}
}

func TestETagNoMatch(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, textHandler("hello"))
	first, _ := etagDo(t, ts, http.MethodGet)
	etag := first.Header.Get("ETag")
	opaque := strings.Trim(etag, `"`)

	for _, inm := range [][]string{
		{`"something-else"`},
		{""},
		{opaque},                           // unquoted
		{`"` + opaque},                     // unterminated
		{`"x` + opaque + `"`},              // prefix differs
		{`"` + opaque + `,"`},              // comma inside the quotes
		{`w/` + etag},                      // lowercase weak prefix is not W/
		{`"` + opaque + `x"`},              // suffix differs
		{strings.Repeat(`"x", `, 10000)},   // long list, no match
		{`"` + strings.Repeat("a", 1<<14)}, // huge unterminated tag
	} {
		resp, body := etagDo(t, ts, http.MethodGet, inm...)
		if resp.StatusCode != 200 || body != "hello" {
			name := inm[0]
			if len(name) > 40 {
				name = name[:40] + "..."
			}
			t.Errorf("If-None-Match %q: got %d %q, want 200 \"hello\"", name, resp.StatusCode, body)
		}
	}
}

func TestETagNotModifiedWithHandlerETag(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct{ handler, inm string }{
		{`"v1"`, `"v1"`},
		{`W/"v1"`, `"v1"`},
		{`"v1"`, `W/"v1"`},
		{`W/"v1"`, `"v0", W/"v1"`},
	} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", tt.handler)
			w.Header().Set("Content-Type", "text/plain")
			io.WriteString(w, "hello")
		})
		resp, body := etagDo(t, ts, http.MethodGet, tt.inm)
		if resp.StatusCode != http.StatusNotModified || body != "" {
			t.Errorf("handler %s, If-None-Match %s: got %d %q, want 304", tt.handler, tt.inm, resp.StatusCode, body)
		}
		if got := resp.Header.Get("ETag"); got != tt.handler {
			t.Errorf("handler %s: 304 ETag = %q", tt.handler, got)
		}
	}
}

func TestETagOtherMethodsPassThrough(t *testing.T) {
	t.Parallel()
	for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodPatch, http.MethodOptions} {
		ts := etagServer(t, textHandler("hello"))
		resp, body := etagDo(t, ts, method, "*")
		if resp.StatusCode != 200 || body != "hello" {
			t.Errorf("%s: got %d %q, want 200 \"hello\"", method, resp.StatusCode, body)
		}
		if etag := resp.Header.Get("ETag"); etag != "" {
			t.Errorf("%s: got ETag %q, want none", method, etag)
		}
	}
}

func TestETagNon200PassesThrough(t *testing.T) {
	t.Parallel()
	for _, status := range []int{
		http.StatusCreated, http.StatusNoContent, http.StatusPartialContent,
		http.StatusFound, http.StatusNotModified, http.StatusNotFound, http.StatusInternalServerError,
	} {
		ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Location", "/elsewhere")
			w.WriteHeader(status)
			io.WriteString(w, "body")
		})
		client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		req, _ := http.NewRequest(http.MethodGet, ts.URL+"/", nil)
		req.Header.Set("If-None-Match", "*")
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if resp.StatusCode != status {
			t.Errorf("status %d: got %d", status, resp.StatusCode)
		}
		wantBody := "body"
		if status == http.StatusNoContent || status == http.StatusNotModified {
			wantBody = ""
		}
		if string(body) != wantBody {
			t.Errorf("status %d: body %q, want %q", status, body, wantBody)
		}
		if etag := resp.Header.Get("ETag"); etag != "" {
			t.Errorf("status %d: got ETag %q, want none", status, etag)
		}
	}
}

// Error responses are not buffered: a flush reaches the client straight away.
func TestETagNon200Streams(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	h := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		io.WriteString(w, "partial")
		w.(http.Flusher).Flush()
		if !rec.Flushed || rec.Body.String() != "partial" || rec.Code != 500 {
			t.Errorf("after Flush: flushed=%v code=%d body=%q", rec.Flushed, rec.Code, rec.Body.String())
		}
	}))
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
}

// The 200 response is buffered: Flush, directly or through http.ResponseController,
// must not send the status, headers or body before the ETag is known.
func TestETagFlushDoesNotSendEarly(t *testing.T) {
	t.Parallel()
	for _, how := range []string{"Flusher", "ResponseController"} {
		rec := httptest.NewRecorder()
		h := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			io.WriteString(w, "hello")
			if how == "Flusher" {
				f, ok := w.(http.Flusher)
				if !ok {
					t.Fatalf("writer is not an http.Flusher")
				}
				f.Flush()
			} else if err := http.NewResponseController(w).Flush(); err != nil {
				t.Errorf("ResponseController.Flush: %v", err)
			}
			if rec.Flushed || rec.Body.Len() != 0 {
				t.Errorf("%s: Flush sent %q early", how, rec.Body.String())
			}
		}))
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
		if rec.Code != 200 || rec.Body.String() != "hello" || rec.Header().Get("ETag") == "" {
			t.Errorf("%s: got %d %q ETag %q", how, rec.Code, rec.Body.String(), rec.Header().Get("ETag"))
		}
	}
}

// Headers changed after the first write are not sent without the middleware;
// buffering must not change that.
func TestETagHeadersAfterWriteIgnored(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Before", "1")
		io.WriteString(w, "hello")
		w.Header().Set("X-After", "1")
		w.Header().Set("ETag", `"late"`)
		w.Header().Del("X-Before")
	})
	resp, _ := etagDo(t, ts, http.MethodGet)
	if resp.Header.Get("X-After") != "" {
		t.Errorf("header set after the first write was sent")
	}
	if resp.Header.Get("X-Before") != "1" {
		t.Errorf("header deleted after the first write was dropped")
	}
	if etag := resp.Header.Get("ETag"); etag == `"late"` || !strongETag.MatchString(etag) {
		t.Errorf("ETag = %q, want one computed from the body", etag)
	}
}

func TestETagInformationalThenOK(t *testing.T) {
	t.Parallel()
	ts := etagServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Link", "</style.css>; rel=preload")
		w.WriteHeader(http.StatusEarlyHints)
		io.WriteString(w, "hello")
	})
	resp, body := etagDo(t, ts, http.MethodGet)
	if resp.StatusCode != 200 || body != "hello" || resp.Header.Get("ETag") == "" {
		t.Errorf("got %d %q ETag %q, want 200 \"hello\" with an ETag", resp.StatusCode, body, resp.Header.Get("ETag"))
	}
}
