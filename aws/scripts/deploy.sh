#!/bin/bash

# SIT314 Smart Light System - AWS Deployment Script
# This script deploys the microservices to AWS Elastic Beanstalk

set -e

echo "🚀 Starting AWS deployment for Smart Light System..."

# Configuration
AWS_REGION=${AWS_REGION:-"us-east-1"}
WEB_TIER_NAME="smart-light-web"
WORKER_TIER_NAME="smart-light-worker"
APPLICATION_NAME="sit314-smart-light"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    print_status "Checking prerequisites..."
    
    if ! command -v aws &> /dev/null; then
        print_error "AWS CLI is not installed. Please install it first."
        exit 1
    fi
    
    if ! command -v eb &> /dev/null; then
        print_error "EB CLI is not installed. Please install it first."
        exit 1
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials not configured. Please run 'aws configure' first."
        exit 1
    fi
    
    print_status "Prerequisites check passed!"
}

# Create SQS Queue
create_sqs_queue() {
    print_status "Creating SQS queue..."
    
    QUEUE_NAME="smart-light-events"
    QUEUE_URL=$(aws sqs create-queue \
        --queue-name $QUEUE_NAME \
        --region $AWS_REGION \
        --attributes '{
            "VisibilityTimeoutSeconds": "300",
            "MessageRetentionPeriod": "1209600",
            "ReceiveMessageWaitTimeSeconds": "20"
        }' \
        --query 'QueueUrl' \
        --output text)
    
    if [ $? -eq 0 ]; then
        print_status "SQS queue created: $QUEUE_URL"
        echo "SQS_QUEUE_URL=$QUEUE_URL" >> .env.aws
    else
        print_error "Failed to create SQS queue"
        exit 1
    fi
}

# Deploy Web Tier
deploy_web_tier() {
    print_status "Deploying Web Tier..."
    
    cd applications/web-tier
    
    # Initialize EB if not exists
    if [ ! -f ".elasticbeanstalk/config.yml" ]; then
        eb init $APPLICATION_NAME --region $AWS_REGION --platform "Node.js 18"
    fi
    
    # Create environment if not exists
    if ! eb list | grep -q $WEB_TIER_NAME; then
        eb create $WEB_TIER_NAME \
            --instance-type t3.micro \
            --platform "Node.js 18" \
            --region $AWS_REGION \
            --service-role aws-elasticbeanstalk-service-role \
            --instance-profile aws-elasticbeanstalk-ec2-role
    fi
    
    # Deploy
    eb deploy $WEB_TIER_NAME
    
    if [ $? -eq 0 ]; then
        WEB_URL=$(eb status $WEB_TIER_NAME | grep "CNAME" | awk '{print $2}')
        print_status "Web Tier deployed successfully: https://$WEB_URL"
        echo "WEB_TIER_URL=https://$WEB_URL" >> ../../.env.aws
    else
        print_error "Web Tier deployment failed"
        exit 1
    fi
    
    cd ../..
}

# Deploy Worker Tier
deploy_worker_tier() {
    print_status "Deploying Worker Tier..."
    
    cd applications/worker-tier
    
    # Initialize EB if not exists
    if [ ! -f ".elasticbeanstalk/config.yml" ]; then
        eb init $APPLICATION_NAME --region $AWS_REGION --platform "Node.js 18"
    fi
    
    # Create environment if not exists
    if ! eb list | grep -q $WORKER_TIER_NAME; then
        eb create $WORKER_TIER_NAME \
            --instance-type t3.micro \
            --platform "Node.js 18" \
            --region $AWS_REGION \
            --service-role aws-elasticbeanstalk-service-role \
            --instance-profile aws-elasticbeanstalk-ec2-role \
            --tier worker
    fi
    
    # Deploy
    eb deploy $WORKER_TIER_NAME
    
    if [ $? -eq 0 ]; then
        print_status "Worker Tier deployed successfully"
        echo "WORKER_TIER_STATUS=deployed" >> ../../.env.aws
    else
        print_error "Worker Tier deployment failed"
        exit 1
    fi
    
    cd ../..
}

# Setup monitoring
setup_monitoring() {
    print_status "Setting up CloudWatch monitoring..."
    
    # Create CloudWatch dashboard
    aws cloudwatch put-dashboard \
        --dashboard-name "SmartLight-System" \
        --dashboard-body '{
            "widgets": [
                {
                    "type": "metric",
                    "properties": {
                        "metrics": [
                            ["SmartLight/Events", "DeviceStateChanged"],
                            ["SmartLight/Devices", "DeviceRegistered"]
                        ],
                        "period": 300,
                        "stat": "Sum",
                        "region": "'$AWS_REGION'",
                        "title": "Device Events"
                    }
                }
            ]
        }' \
        --region $AWS_REGION
    
    print_status "CloudWatch monitoring setup completed"
}

# Main deployment function
main() {
    print_status "Starting Smart Light System deployment to AWS..."
    
    # Check prerequisites
    check_prerequisites
    
    # Create infrastructure
    create_sqs_queue
    
    # Deploy applications
    deploy_web_tier
    deploy_worker_tier
    
    # Setup monitoring
    setup_monitoring
    
    print_status "🎉 Deployment completed successfully!"
    print_status "Web Tier URL: $(grep WEB_TIER_URL .env.aws | cut -d'=' -f2)"
    print_status "SQS Queue URL: $(grep SQS_QUEUE_URL .env.aws | cut -d'=' -f2)"
    
    print_warning "Don't forget to:"
    print_warning "1. Configure environment variables in EB console"
    print_warning "2. Set up SSL certificate for HTTPS"
    print_warning "3. Configure Auto Scaling parameters"
    print_warning "4. Test the deployment"
}

# Run main function
main "$@"
