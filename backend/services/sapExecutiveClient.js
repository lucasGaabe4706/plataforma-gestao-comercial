// backend/services/sapExecutiveClient.js

const SAP_COMPANIES = {
	LATAM: {
		HML: {
			baseUrl: process.env.SAP_SL_BASE_URL,
			companyDb: process.env.SAP_COMPANY_DB,
			username: process.env.SAP_USERNAME,
			password: process.env.SAP_PASSWORD,
		},
		PRD: {
			baseUrl: process.env.SAP_LATAM_PRD_SL_BASE_URL,
			companyDb: process.env.SAP_LATAM_PRD_COMPANY_DB,
			username: process.env.SAP_LATAM_PRD_USERNAME,
			password: process.env.SAP_LATAM_PRD_PASSWORD,
		},
	},
	APAC: {
		HML: {
			baseUrl: process.env.SAP_APAC_SL_BASE_URL,
			companyDb: process.env.SAP_APAC_COMPANY_DB,
			username: process.env.SAP_APAC_USERNAME,
			password: process.env.SAP_APAC_PASSWORD,
		},
		PRD: {
			baseUrl: process.env.SAP_APAC_PRD_SL_BASE_URL,
			companyDb: process.env.SAP_APAC_PRD_COMPANY_DB,
			username: process.env.SAP_APAC_PRD_USERNAME,
			password: process.env.SAP_APAC_PRD_PASSWORD,
		},
	},
};

function normalizeSapBaseUrl(baseUrl) {
	if (!baseUrl) return null;

	const cleanUrl = baseUrl.replace(/\/$/, "");

	if (cleanUrl.endsWith("/b1s/v1")) {
		return cleanUrl;
	}

	return `${cleanUrl}/b1s/v1`;
}

function getSapConfig(empresaId, ambiente = "HML") {
	const empresaConfig = SAP_COMPANIES[empresaId];

	if (!empresaConfig) {
		throw new Error(`Empresa SAP inválida: ${empresaId}`);
	}

	const config = empresaConfig[ambiente];

	if (!config) {
		throw new Error(`Ambiente SAP inválido: ${empresaId}/${ambiente}`);
	}

	if (
		!config.baseUrl ||
		!config.companyDb ||
		!config.username ||
		!config.password
	) {
		throw new Error(
			`Configuração SAP incompleta para ${empresaId}/${ambiente}. Verifique variáveis de ambiente.`
		);
	}

	return {
		...config,
		baseUrl: normalizeSapBaseUrl(config.baseUrl),
	};
}

function extrairCookieSessao(setCookieHeader) {
	if (!setCookieHeader) return null;

	const cookies = setCookieHeader
		.split(",")
		.map((item) => item.split(";")[0].trim())
		.filter(Boolean);

	const b1Session = cookies.find((item) => item.startsWith("B1SESSION="));
	const routeId = cookies.find((item) => item.startsWith("ROUTEID="));

	return [b1Session, routeId].filter(Boolean).join("; ");
}

async function sapLogin(empresaId, ambiente = "HML") {
	const config = getSapConfig(empresaId, ambiente);

	const response = await fetch(`${config.baseUrl}/Login`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			CompanyDB: config.companyDb,
			UserName: config.username,
			Password: config.password,
		}),
	});

	if (!response.ok) {
		const text = await response.text();

		throw new Error(
			`Falha no login SAP ${empresaId}/${ambiente}: HTTP ${response.status} - ${text}`
		);
	}

	const setCookie = response.headers.get("set-cookie");
	const sessionCookie = extrairCookieSessao(setCookie);

	if (!sessionCookie) {
		throw new Error(
			`Login SAP ${empresaId}/${ambiente} não retornou B1SESSION/ROUTEID válido.`
		);
	}

	return {
		config,
		cookie: sessionCookie,
	};
}

async function sapFetchJsonWithSession({ config, cookie, empresaId, ambiente, path }) {
	const url = path.startsWith("http")
		? path
		: `${config.baseUrl}/${path.replace(/^\//, "")}`;

	const response = await fetch(url, {
		method: "GET",
		headers: {
			Cookie: cookie,
			Accept: "application/json",
		},
	});

	if (!response.ok) {
		const text = await response.text();

		throw new Error(
			`Erro SAP ${empresaId}/${ambiente}: HTTP ${response.status} - ${text}`
		);
	}

	return response.json();
}

export async function sapFetchAllPages({
	empresaId,
	ambiente = "HML",
	path,
}) {
	const { config, cookie } = await sapLogin(empresaId, ambiente);

	const linhas = [];
	let paginas = 0;
	let nextPath = path;

	while (nextPath) {
		paginas += 1;

		const data = await sapFetchJsonWithSession({
			config,
			cookie,
			empresaId,
			ambiente,
			path: nextPath,
		});

		linhas.push(...(data.value ?? []));

		nextPath =
	data["@odata.nextLink"] ??
	data["odata.nextLink"] ??
	null;
	}

	return {
		linhas,
		paginas,
		totalLinhas: linhas.length,
	};
}