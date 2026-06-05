import hana from "@sap/hana-client";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
	path: path.resolve(__dirname, "../.env"),
	override: true,
});

function getServerNode() {
	return "saphaar70:30015";
}

export function executarQueryHana(sql, params = []) {
	return new Promise((resolve, reject) => {
		const conn = hana.createConnection();
		const serverNode = getServerNode();


		conn.connect(
			{
				serverNode,
				uid: process.env.HANA_USER,
				pwd: process.env.HANA_PASSWORD,
			},
			(err) => {
				if (err) {
					return reject(err);
				}

				conn.exec(sql, params, (queryErr, rows) => {
					conn.disconnect();

					if (queryErr) {
						return reject(queryErr);
					}

					resolve(rows);
				});
			}
		);
	});
}