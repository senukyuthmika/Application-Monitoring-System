pipeline {
    agent {
        label 'rootless-docker'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '10'))
        timeout(time: 30, unit: 'MINUTES')
    }

    parameters {
        booleanParam(
            name: 'RUN_LINT',
            defaultValue: false,
            description: 'Run frontend ESLint check (enable once existing lint errors in App.jsx are resolved)'
        )
        booleanParam(
            name: 'PUSH_IMAGES',
            defaultValue: false,
            description: 'Push built Docker images to DOCKER_REGISTRY'
        )
        string(
            name: 'DOCKER_REGISTRY',
            defaultValue: '',
            description: 'Optional Docker registry/namespace (e.g. docker.io/username or ghcr.io/org)'
        )
        booleanParam(
            name: 'DEPLOY_STACK',
            defaultValue: false,
            description: 'Deploy the full Docker Compose stack on main/master or single-branch pipelines'
        )
    }

    environment {
        BACKEND_IMAGE         = 'app-monitor-backend'
        FRONTEND_IMAGE        = 'app-monitor-frontend'
        DOCKER_CREDENTIALS_ID = 'docker-registry-creds'
        COMPOSE_PROJECT_NAME  = 'application-monitoring-system'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    def shortCommit = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()
                    env.IMAGE_TAG = "${shortCommit}-${env.BUILD_NUMBER}"
                }
                echo "Building commit tag: ${env.IMAGE_TAG}"
            }
        }

        stage('CI - Validate & Build') {
            parallel {
                stage('Backend CI') {
                    steps {
                        dir('backend') {
                            sh '''
                                set -e
                                npm ci
                                find . -name '*.js' -not -path './node_modules/*' -exec node --check {} +
                            '''
                        }
                    }
                }

                stage('Frontend CI') {
                    steps {
                        dir('frontend') {
                            withEnv(["SHOULD_RUN_LINT=${params.RUN_LINT}"]) {
                                sh '''
                                    set -e
                                    npm ci
                                    if [ "$SHOULD_RUN_LINT" = "true" ]; then
                                        npm run lint
                                    fi
                                    npm run build
                                '''
                            }
                        }
                    }
                }
            }
        }

        stage('Build Docker Images') {
            parallel {
                stage('Build Backend Image') {
                    steps {
                        sh '''
                            set -e
                            docker build -t "$BACKEND_IMAGE:$IMAGE_TAG" -t "$BACKEND_IMAGE:latest" ./backend
                        '''
                    }
                }

                stage('Build Frontend Image') {
                    steps {
                        sh '''
                            set -e
                            docker build -t "$FRONTEND_IMAGE:$IMAGE_TAG" -t "$FRONTEND_IMAGE:latest" ./frontend
                        '''
                    }
                }
            }
        }

        stage('Push Docker Images') {
            when {
                expression { params.PUSH_IMAGES && params.DOCKER_REGISTRY?.trim() }
            }
            steps {
                withEnv(["TARGET_REGISTRY=${params.DOCKER_REGISTRY.trim().replaceAll('/+$', '')}"]) {
                    withCredentials([
                        usernamePassword(
                            credentialsId: env.DOCKER_CREDENTIALS_ID,
                            usernameVariable: 'REGISTRY_USER',
                            passwordVariable: 'REGISTRY_PASS'
                        )
                    ]) {
                        sh '''
                            set -e
                            REGISTRY_HOST=$(echo "$TARGET_REGISTRY" | cut -d'/' -f1)
                            if echo "$REGISTRY_HOST" | grep -q '\\.'; then
                                echo "$REGISTRY_PASS" | docker login "$REGISTRY_HOST" -u "$REGISTRY_USER" --password-stdin
                            else
                                echo "$REGISTRY_PASS" | docker login -u "$REGISTRY_USER" --password-stdin
                            fi

                            docker tag "$BACKEND_IMAGE:$IMAGE_TAG" "$TARGET_REGISTRY/$BACKEND_IMAGE:$IMAGE_TAG"
                            docker tag "$BACKEND_IMAGE:latest" "$TARGET_REGISTRY/$BACKEND_IMAGE:latest"
                            docker push "$TARGET_REGISTRY/$BACKEND_IMAGE:$IMAGE_TAG"
                            docker push "$TARGET_REGISTRY/$BACKEND_IMAGE:latest"

                            docker tag "$FRONTEND_IMAGE:$IMAGE_TAG" "$TARGET_REGISTRY/$FRONTEND_IMAGE:$IMAGE_TAG"
                            docker tag "$FRONTEND_IMAGE:latest" "$TARGET_REGISTRY/$FRONTEND_IMAGE:latest"
                            docker push "$TARGET_REGISTRY/$FRONTEND_IMAGE:$IMAGE_TAG"
                            docker push "$TARGET_REGISTRY/$FRONTEND_IMAGE:latest"
                        '''
                    }
                }
            }
            post {
                always {
                    sh 'docker logout || true'
                }
            }
        }

        stage('CD - Deploy Stack') {
            when {
                allOf {
                    expression { params.DEPLOY_STACK }
                    anyOf {
                        branch 'main'
                        branch 'master'
                        expression { env.BRANCH_NAME == null }
                    }
                }
            }
            steps {
                sh '''
                    set -e
                    # Starts dependencies on a fresh host; leaves them alone if already running.
                    docker compose up -d postgres prometheus grafana
                    docker compose up -d --build --no-deps backend frontend
                '''
            }
        }

        stage('CD - Smoke Test') {
            when {
                allOf {
                    expression { params.DEPLOY_STACK }
                    anyOf {
                        branch 'main'
                        branch 'master'
                        expression { env.BRANCH_NAME == null }
                    }
                }
            }
            steps {
                sh '''
                    set -e
                    echo "Waiting for backend health endpoint..."
                    for i in $(seq 1 20); do
                        if curl -sf http://localhost:5000/api/status >/dev/null; then
                            echo "Backend is healthy."
                            break
                        fi
                        if [ "$i" -eq 20 ]; then
                            echo "Backend failed health check."
                            docker compose logs --tail=50 backend postgres
                            exit 1
                        fi
                        sleep 3
                    done

                    curl -sf http://localhost:5000/metrics >/dev/null
                    curl -sf http://localhost:5173 >/dev/null
                    echo "Backend (/api/status, /metrics) and Frontend (5173) smoke checks passed."
                '''
            }
        }
    }

    post {
        always {
            sh 'docker image prune -f || true'
        }
        success {
            echo "Pipeline succeeded for image tag ${env.IMAGE_TAG ?: env.BUILD_NUMBER}."
        }
        failure {
            echo "Pipeline failed. Check stage logs for details."
        }
    }
}
