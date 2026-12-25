// Leaves moving in the wind.
shader_type canvas_item;
uniform float amount = 0.02;
uniform float pace = 1.1;
void vertex() {
	vec2 at = MODEL_MATRIX[3].xy;
	VERTEX.x -= VERTEX.y * sin(TIME * pace + at.x * 0.013 + at.y * 0.011) * amount;
}
