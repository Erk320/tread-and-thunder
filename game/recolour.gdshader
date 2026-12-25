// Team colour, live: final pixel = base picture + mask * colour. Lighting still uses the normal map.
shader_type canvas_item;
uniform sampler2D mask : filter_linear_mipmap;
uniform vec4 team : source_color = vec4(0.23, 0.5, 0.94, 1.0);
void fragment() {
	vec4 b = texture(TEXTURE, UV);
	COLOR = vec4(b.rgb + texture(mask, UV).r * team.rgb, b.a);
}
