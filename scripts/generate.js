const fs = require('fs');
const path = require('path');
const inquirer = require('inquirer');
const chalk = require('chalk');
const ora = require('ora');
const figlet = require('figlet');

async function main() {
    console.clear();
    console.log(chalk.blue(figlet.textSync('SaaS Boilerplate', { horizontalLayout: 'full' })));
    console.log(chalk.cyan('🚀 SaaS Boilerplate Generator\n'));
    console.log(chalk.dim('Stack: Go 1.24 (Echo+GORM) • React 19 (Vite+Tailwind) • Bun • PostgreSQL\n'));

    const answers = await inquirer.prompt([
        {
            type: 'input',
            name: 'appName',
            message: 'App Name:',
            default: 'My SaaS',
            validate: input => input ? true : 'App Name is required'
        },
        {
            type: 'input',
            name: 'moduleName',
            message: 'Backend Module Name:',
            default: 'my-saas-backend',
            validate: input => /^[a-z0-9-]+$/.test(input) ? true : 'Module name must be lowercase alphanumeric with hyphens'
        },
        {
            type: 'input',
            name: 'backendPort',
            message: 'Backend Port:',
            default: '3001',
            validate: input => /^\d+$/.test(input) ? true : 'Port must be a number'
        },
        {
            type: 'input',
            name: 'frontendPort',
            message: 'Frontend Port:',
            default: '3002',
            validate: input => /^\d+$/.test(input) ? true : 'Port must be a number'
        },
        {
            type: 'input',
            name: 'proxyPort',
            message: 'Reverse Proxy Port:',
            default: '7777',
            validate: input => /^\d+$/.test(input) ? true : 'Port must be a number'
        },
        {
            type: 'input',
            name: 'targetDirInput',
            message: 'Target Directory:',
            validate: input => input ? true : 'Target directory is required'
        }
    ]);

    const { appName, moduleName, backendPort, frontendPort, proxyPort, targetDirInput } = answers;
    const sourceDir = path.resolve(__dirname, '..');
    const targetDir = path.resolve(process.cwd(), targetDirInput);

    console.log(`\n${chalk.bold('📋 Configuration:')}`);
    console.log(`  ${chalk.green('App Name:')}       ${appName}`);
    console.log(`  ${chalk.green('Module Name:')}    ${moduleName}`);
    console.log(`  ${chalk.green('Backend Port:')}   ${backendPort}`);
    console.log(`  ${chalk.green('Frontend Port:')}  ${frontendPort}`);
    console.log(`  ${chalk.green('Proxy Port:')}     ${proxyPort}`);
    console.log(`  ${chalk.green('Target:')}         ${targetDir}`);

    const { confirm } = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirm',
        message: 'Proceed with generation?',
        default: true
    }]);

    if (!confirm) {
        console.log(chalk.yellow('\nAborted.'));
        process.exit(0);
    }

    if (fs.existsSync(targetDir)) {
        console.error(chalk.red(`\n❌ Target directory ${targetDir} already exists.`));
        process.exit(1);
    }

    console.log();
    const spinner = ora('Copying files...').start();

    try {
        copyRecursiveSync(sourceDir, targetDir, ['.git', 'node_modules', 'dist', 'bin', 'tmp', '.gemini', 'scripts']);
        spinner.succeed('Files copied successfully');

        spinner.start('Configuring project...');

        // 1. Backend: go.mod & imports
        const backendDir = path.join(targetDir, 'apps', 'backend');
        if (fs.existsSync(backendDir)) {
            replaceInFile(path.join(backendDir, 'go.mod'), 'module boilerplate-saas-backend', `module ${moduleName}`);
            replaceInDir(backendDir, 'boilerplate-saas-backend', moduleName, ['.go']);

            const envExample = path.join(backendDir, '.env.example');
            if (fs.existsSync(envExample)) {
                let content = fs.readFileSync(envExample, 'utf8');
                content = content.replace(/APP_NAME=.*/, `APP_NAME=${appName}`);
                content = content.replace(/PORT=3001/, `PORT=${backendPort}`);
                fs.writeFileSync(envExample, content);
                fs.writeFileSync(path.join(backendDir, '.env'), content);
            }
        }

        // 2. Frontend: vite.config.ts & folders
        const frontendDir = path.join(targetDir, 'apps', 'frontend');
        if (fs.existsSync(frontendDir)) {
            replaceInFile(path.join(frontendDir, 'vite.config.ts'), 'port: 3002', `port: ${frontendPort}`);
            replaceInFile(path.join(frontendDir, 'index.html'), '<title>SaaS Boilerplate</title>', `<title>${appName}</title>`);
            replaceInFile(path.join(frontendDir, 'package.json'), '"name": "boilerplate-saas-frontend"', `"name": "${moduleName}-frontend"`);
        }

        // 3. Proxy: main.go
        const proxyDir = path.join(targetDir, 'apps', 'reverse-proxy');
        if (fs.existsSync(proxyDir)) {
            replaceInFile(path.join(proxyDir, 'main.go'), 'port = "7777"', `port = "${proxyPort}"`);
            replaceInFile(path.join(proxyDir, 'main.go'), 'backendURL = "http://localhost:3001"', `backendURL = "http://localhost:${backendPort}"`);
        }

        // 4. Docker Compose
        const dockerCompose = path.join(targetDir, 'docker-compose.yml');
        if (fs.existsSync(dockerCompose)) {
            let content = fs.readFileSync(dockerCompose, 'utf8');
            content = content.replace(/- "3001"/g, `- "${backendPort}"`);
            content = content.replace(/PORT=3001/g, `PORT=${backendPort}`);
            content = content.replace(/- "7777"/g, `- "${proxyPort}"`);
            content = content.replace(/PORT=7777/g, `PORT=${proxyPort}`);
            content = content.replace(/saas-backend:3001/g, `saas-backend:${backendPort}`);
            content = content.replace(/APP_NAME=\${APP_NAME:-Dragon Ball}/, `APP_NAME=\${APP_NAME:-${appName}}`);
            fs.writeFileSync(dockerCompose, content);
        }

        // 5. Root package.json
        const packageJson = path.join(targetDir, 'package.json');
        if (fs.existsSync(packageJson)) {
            let content = fs.readFileSync(packageJson, 'utf8');
            content = content.replace(/"name": "boilerplate-saas-fullstack-go-react"/, `"name": "${moduleName}-root"`);
            content = content.replace(/3001/g, backendPort);
            content = content.replace(/3002/g, frontendPort);
            content = content.replace(/3001/g, backendPort);
            content = content.replace(/7777/g, proxyPort);
            fs.writeFileSync(packageJson, content);
        }

        // 6. Kill Scripts (bat, ps1, sh)
        ['kill_port.bat', 'kill_port.ps1', 'kill_port.sh'].forEach(script => {
            const scriptPath = path.join(targetDir, script);
            if (fs.existsSync(scriptPath)) {
                let content = fs.readFileSync(scriptPath, 'utf8');
                content = content.replace(/3001/g, backendPort);
                content = content.replace(/3002/g, frontendPort);
                content = content.replace(/7777/g, proxyPort);
                fs.writeFileSync(scriptPath, content);
            }
        });

        spinner.succeed('Project configured successfully');

        console.log(chalk.green('\n✅ Generation complete!'));
        console.log(`\nNext steps:`);
        console.log(`1. ${chalk.cyan(`cd ${targetDir}`)}`);
        console.log(`2. ${chalk.cyan('bun install')}`);
        console.log(`3. ${chalk.cyan('bun run dev')}`);

    } catch (error) {
        spinner.fail('An error occurred');
        console.error(chalk.red(error));
        process.exit(1);
    }
}

function copyRecursiveSync(src, dest, ignoreList = []) {
    if (!fs.existsSync(src)) return;
    const stats = fs.statSync(src);
    if (stats.isDirectory()) {
        if (!fs.existsSync(dest)) fs.mkdirSync(dest);
        fs.readdirSync(src).forEach(childItemName => {
            if (ignoreList.includes(childItemName)) return;
            copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName), ignoreList);
        });
    } else {
        fs.copyFileSync(src, dest);
    }
}

function replaceInFile(filePath, searchValue, replaceValue) {
    if (!fs.existsSync(filePath)) return;
    const content = fs.readFileSync(filePath, 'utf8');
    const newContent = content.replace(new RegExp(escapeRegExp(searchValue), 'g'), replaceValue);
    if (content !== newContent) {
        fs.writeFileSync(filePath, newContent);
    }
}

function replaceInDir(dirPath, searchValue, replaceValue, extensions) {
    if (!fs.existsSync(dirPath)) return;
    fs.readdirSync(dirPath).forEach(file => {
        const filePath = path.join(dirPath, file);
        const stats = fs.statSync(filePath);
        if (stats.isDirectory()) {
            replaceInDir(filePath, searchValue, replaceValue, extensions);
        } else if (extensions.some(ext => file.endsWith(ext))) {
            replaceInFile(filePath, searchValue, replaceValue);
        }
    });
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

main();
