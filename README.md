# QuickCart Feedback Intelligence System

The QuickCart Feedback Intelligence System is a full-stack web application that helps businesses collect, manage, and analyze customer feedback. It converts raw customer reviews into structured data so that teams can identify problems, track customer satisfaction, and make better business decisions.

## How the System Works

1. Customers submit feedback through forms or CSV file uploads.
2. The backend processes and stores the feedback in a SQLite database using Prisma ORM.
3. Reviews are categorized by sentiment (Positive, Neutral, or Negative) and business category.
4. If a review has a low rating (2 stars or below) or negative sentiment, the system automatically creates an alert.
5. All important actions are recorded in an audit log for tracking and transparency.

## Main Features

### Dashboard

* Displays total feedback count.
* Shows rating distribution and sentiment analysis.
* Tracks active alerts and manual overrides.

### Feedback Management

* View all customer reviews.
* Filter feedback by category, sentiment, or status.
* Search and analyze customer comments.

### CSV Upload

* Upload bulk customer feedback through CSV files.
* Automatically validates and stores data.
* Generates alerts for critical reviews.

### Alert Management

* Displays unresolved customer issues.
* Allows operators to mark alerts as resolved.
* Helps teams respond quickly to customer complaints.

### Manual Override

* Administrators can edit incorrect classifications.
* All changes are tracked for accountability.

### Audit Logs

* Maintains a history of system activities.
* Records feedback creation, updates, alert resolutions, and overrides.


## Business Benefits

* Improves customer satisfaction tracking.
* Identifies recurring customer issues.
* Automates alert generation for critical feedback.
* Provides visual analytics for decision-making.
* Maintains complete audit records for transparency.

## Executive Report

The system can generate a PDF report containing:

* Key performance metrics
* Sentiment analysis results
* Category-wise trends
* Operational recommendations

This allows managers and stakeholders to quickly understand customer feedback trends and take necessary actions.
> "QuickCart Feedback Intelligence System is a full-stack customer feedback analytics platform built using React, Express, Prisma, and SQLite. It allows users to upload feedback data, automatically classifies reviews by sentiment and category, generates alerts for negative feedback, maintains audit logs, and provides dashboards with analytics and PDF reports. The goal is to help businesses monitor customer satisfaction and respond quickly to customer issues."
