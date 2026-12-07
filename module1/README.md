# Module 1: Generation

This module focus on the act of interact with an AI model. It's designed to support individual and collaborative creation of requests that will be sent to AI. The main component of this module is the physical server that represents one selected condition from the AI environmental infrastructure, the datacenters and their servers processing together over billions of request weekly. This one part of the infrastructure that most users never meet, see or even know about. The physical server in this module will not be the actual server that handles the response, but will serve as a middle-man, sending and receiving the data. However, for the purpose of an exhibition, the physical server will be mounted with leds and some real server fans that through a simple program will regulate their intensity based on the prompts that are being sent. The reason for this is to give the visitors a feel of the real physical reaction that actually happens somewhere inside a datacenter everyday when users all over the world send their requests.

## About this module

An interactive installation interface where visitors use physical or keyboard controls to vary a prompt task and subject, then submit a generation request.

The frontend presents the changing prompt and request feedback. The backend generates and stores the result, including EcoLogits environmental-impact estimates, in Supabase for use by a separate dashboard application.

## Controls

| Input        | Action         |
| ------------ | -------------- |
| Up / Down    | Change task    |
| Left / Right | Change subject |
| Enter        | Submit request |

The physical controller is intended to map:

- joystick buttons to task navigation;
- a potentiometer to subject navigation;
- a button to request submission.

## Prerequisites

Install:

- Python 3
- Node.js and npm
- A Supabase project and credentials
- An API key for the configured generation provider

## First-time setup

### 1. Clone the repository

```bash
git clone <REPOSITORY_URL>
cd module1
```
