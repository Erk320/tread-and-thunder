// Leaves moving in the wind.
shader_type canvas_item;
uniform float amount = 0.02;
uniform float pace = 1.1;
uniform float gust = 0.0; // how hard it blows right now
void vertex() {
	vec2 at = MODEL_MATRIX[3].xy;
	VERTEX.x -= VERTEX.y * sin(TIME * pace + at.x * 0.013 + at.y * 0.011) * amount * (1.0 + gust * 1.6);
	VERTEX.x -= VERTEX.y * gust * amount * (0.9 + 0.5 * sin(TIME * 4.3 + at.x * 0.02)); // bent away from the wind
}
