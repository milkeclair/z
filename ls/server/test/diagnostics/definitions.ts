export const definitions = [
	"# $code [code]: commands",
	'run_code() { print "$code" }',
	"# $1: value",
	'needs() { print "$1" }',
	"",
].join("\n");
