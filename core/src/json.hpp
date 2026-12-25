// A small JSON reader, so the core, the tests and the match runner read the same number files as the game.
// No exceptions: a broken file gives an empty value, and has() tells you so.
#pragma once
#include <cstdlib>
#include <string>
#include <utility>
#include <vector>

namespace tt {
class Json {
public:
	enum Kind { NUL, BOOL, NUM, STR, ARR, OBJ } kind = NUL;
	double num = 0;
	std::string str;
	std::vector<Json> arr;
	std::vector<std::pair<std::string, Json>> obj;

	static Json parse(const std::string &text) {
		const char *p = text.c_str();
		Json v;
		if (!read(p, p + text.size(), v)) return Json();
		return v;
	}
	bool has(const char *key) const { return find(key) != nullptr; }
	const Json &operator[](const char *key) const { const Json *v = find(key); return v ? *v : none(); }
	const Json &operator[](int i) const { return i >= 0 && i < int(arr.size()) ? arr[size_t(i)] : none(); }
	size_t size() const { return kind == OBJ ? obj.size() : arr.size(); }
	double n(double fallback = 0) const { return kind == NUM || kind == BOOL ? num : fallback; }
	int i(int fallback = 0) const { return int(n(fallback)); }

private:
	static const Json &none() { static const Json v; return v; }
	const Json *find(const char *key) const {
		for (const auto &e : obj) if (e.first == key) return &e.second;
		return nullptr;
	}
	static void space(const char *&p, const char *end) { while (p < end && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++; }
	static bool text(const char *&p, const char *end, std::string &out) {
		if (p >= end || *p != '"') return false;
		for (p++; p < end && *p != '"'; p++) {
			if (*p != '\\') { out += *p; continue; }
			if (++p >= end) return false;
			if (*p == 'n') out += '\n';
			else if (*p == 't') out += '\t';
			else if (*p == 'u') { if (end - p < 5) return false; out += '?'; p += 4; } // the core never shows text
			else out += *p;
		}
		return p++ < end;
	}
	static bool read(const char *&p, const char *end, Json &v) {
		space(p, end);
		if (p >= end) return false;
		if (*p == '{' || *p == '[') {
			const bool is_obj = *p++ == '{';
			const char close = is_obj ? '}' : ']';
			v.kind = is_obj ? OBJ : ARR;
			for (space(p, end); p < end && *p != close; space(p, end)) {
				std::string key;
				if (is_obj) { if (!text(p, end, key)) return false; space(p, end); if (p >= end || *p++ != ':') return false; }
				Json child;
				if (!read(p, end, child)) return false;
				if (is_obj) v.obj.emplace_back(std::move(key), std::move(child)); else v.arr.push_back(std::move(child));
				space(p, end);
				if (p < end && *p == ',') p++;
				else if (p >= end || *p != close) return false;
			}
			return p++ < end;
		}
		if (*p == '"') { v.kind = STR; return text(p, end, v.str); }
		const std::string rest(p, size_t(end - p < 5 ? end - p : 5));
		if (rest.compare(0, 4, "true") == 0) { v.kind = BOOL; v.num = 1; p += 4; return true; }
		if (rest.compare(0, 5, "false") == 0) { v.kind = BOOL; p += 5; return true; }
		if (rest.compare(0, 4, "null") == 0) { p += 4; return true; }
		char *stop = nullptr;
		v.num = std::strtod(p, &stop);
		if (stop == p) return false;
		v.kind = NUM; p = stop;
		return true;
	}
};
} // namespace tt
