
// SMART AGRICULTURE SYSTEM
// FIREBASE CONNECTION + LIVE DASHBOARD + FIVE SENSOR GRAPHS

const firebaseConfig = {
    apiKey: "AIzaSyC7PHuWclvItu6WBorUc79f-I3ktiVEHPY",
    authDomain: "my-first-firebase-projec-236ca.firebaseapp.com",
    databaseURL: "https://my-first-firebase-projec-236ca-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "my-first-firebase-projec-236ca",
    storageBucket: "my-first-firebase-projec-236ca.firebasestorage.app",
    messagingSenderId: "931208576310",
    appId: "1:931208576310:web:fadbbfb43fb6319b990797",
    measurementId: "G-TVRQ259C3F"
};

let database;

let sensorCharts = {};

let lastSubmittedFingerprint = null;


// START DASHBOARD
document.addEventListener("DOMContentLoaded", function () {

    if (typeof firebase === "undefined") {
        console.error("Firebase libraries did not load.");
        setDeviceStatus("Firebase library error", false);
        return;
    }

    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }

    database = firebase.database();

    createAllSensorCharts();

    firebase.auth().signInAnonymously()
        .then(function () {

            console.log("Firebase authentication successful.");

            setDeviceStatus(
                "Connected to Firebase - waiting for device",
                false
            );

            listenForSensorData();
            listenForSensorHistory();

        })
        .catch(function (error) {

            console.error("Authentication error:", error);
            setDeviceStatus("Authentication failed", false);

        });
});


// DEVICE STATUS DISPLAY
function setDeviceStatus(message, online) {

    const status = document.getElementById("device-status");
    const indicator = document.getElementById("connection-indicator");

    if (status) status.textContent = message;

    if (indicator) {
        indicator.style.backgroundColor =
            online ? "#16a34a" : "#dc2626";
    }
}


// CREATE SENSOR READING FINGERPRINT
function getReadingFingerprint(data) {

    return JSON.stringify({
        soilMoisture: data.soilMoisture ?? null,
        soilTemperature: data.soilTemperature ?? null,
        soilPH: data.soilPH ?? null,
        airTemperature: data.airTemperature ?? null,
        airHumidity: data.airHumidity ?? null,
        irrigationStatus: String(data.irrigationStatus || "OFF").toUpperCase()
    });
}


// LISTEN FOR LATEST SENSOR DATA
function listenForSensorData() {

    database.ref("sensorData").on("value", function (snapshot) {

        const data = snapshot.val();

        if (!data) {
            setDeviceStatus("Connected - waiting for sensor data", false);
            return;
        }

        updateSensorDisplay(data);
        updateLiveIndicators(data);
        updateIrrigationStatus(data);

        recordSensorHistory(data);

        if (data.lastUpdated) {

            const lastUpdate = Number(data.lastUpdated);
            const online = Date.now() - lastUpdate < 60000;

            setDeviceStatus(
                online ? "ESP32 is online" : "ESP32 is offline",
                online
            );

        } else {

            setDeviceStatus(
                "Data received - device status unknown",
                false
            );

        }

    }, function (error) {

        console.error("Database read error:", error);
        setDeviceStatus("Database access denied - check Firebase rules", false);

    });
}


// SAVE CHANGED READINGS TO SENSOR HISTORY
function recordSensorHistory(data) {

    const fingerprint = getReadingFingerprint(data);

    if (fingerprint === lastSubmittedFingerprint) {
        return;
    }

    lastSubmittedFingerprint = fingerprint;

    const historyRef = database.ref("sensorHistory");

    historyRef.once("value")
        .then(function (snapshot) {

            let latestReading = null;
            let latestTime = 0;

            snapshot.forEach(function (child) {

                const reading = child.val();

                if (reading && Number(reading.recordedAt) > latestTime) {
                    latestTime = Number(reading.recordedAt);
                    latestReading = reading;
                }

            });

            if (
                latestReading &&
                getReadingFingerprint(latestReading) === fingerprint
            ) {
                return;
            }

            const historyEntry = {
                soilMoisture: Number(data.soilMoisture),
                soilTemperature: Number(data.soilTemperature),
                soilPH: Number(data.soilPH),
                airTemperature: Number(data.airTemperature),
                airHumidity: Number(data.airHumidity),
                irrigationStatus: String(data.irrigationStatus || "OFF").toUpperCase(),
                recordedAt: Date.now()
            };

            return historyRef.push(historyEntry);

        })
        .then(function () {

            console.log("Sensor history checked/saved successfully.");

        })
        .catch(function (error) {

            lastSubmittedFingerprint = null;

            console.error("History saving failed:", error);

        });
}


// LISTEN FOR SAVED SENSOR HISTORY
function listenForSensorHistory() {

    database.ref("sensorHistory").on("value", function (snapshot) {

        const readings = [];

        snapshot.forEach(function (child) {

            const reading = child.val();

            if (reading && reading.recordedAt) {
                readings.push(reading);
            }

        });

        // ARRANGE READINGS FROM OLDEST TO NEWEST
        readings.sort(function (a, b) {
            return Number(a.recordedAt) - Number(b.recordedAt);
        });

        // UPDATE ALL FIVE GRAPHS
        updateAllSensorCharts(readings);

        console.log("Sensor history loaded:", readings.length, "readings.");

    }, function (error) {

        console.error("History reading failed:", error);

    });
}


// DISPLAY SENSOR READINGS
function updateSensorDisplay(data) {

    const readings = {
        "moisture": data.soilMoisture,
        "soil-temperature": data.soilTemperature,
        "soil-ph": data.soilPH,
        "air-temperature": data.airTemperature,
        "humidity": data.airHumidity
    };

    Object.keys(readings).forEach(function (id) {

        const element = document.getElementById(id);

        if (
            element &&
            readings[id] !== undefined &&
            readings[id] !== null
        ) {
            element.textContent = readings[id];
        }

    });
}
// UPDATE LIVE ANIMATED SENSOR INDICATORS

function updateLiveIndicators(data) {

    function getValue(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element && value !== null) {
            element.textContent = value;
        }
    }

    function setHeight(id, value) {
        const element = document.getElementById(id);
        if (element && value !== null) {
            element.style.height = value + "%";
        }
    }

    // SOIL MOISTURE
    const moisture = getValue(data.soilMoisture);

    if (moisture !== null) {
        const level = Math.max(0, Math.min(100, moisture));

        setText("live-moisture", moisture + "%");
        setHeight("moisture-fill", level);

        setText(
            "moisture-condition",
            moisture < 30 ? "Low moisture" :
            moisture < 70 ? "Moderate moisture" :
            "High moisture"
        );
    }

    // SOIL TEMPERATURE
    const soilTemp = getValue(data.soilTemperature);

    if (soilTemp !== null) {
        const level = Math.max(0, Math.min(100, (soilTemp / 60) * 100));

        setText("live-soil-temperature", soilTemp + "°C");
        setHeight("soil-temp-fill", level);
        setText("soil-temp-condition", "Current soil temperature");
    }

    // SOIL pH
    const ph = getValue(data.soilPH);

    if (ph !== null) {
        const level = Math.max(0, Math.min(14, ph));

        setText("live-soil-ph", ph.toFixed(1));

        const marker = document.getElementById("ph-marker");

        if (marker) {
            marker.style.left = (level / 14 * 100) + "%";
        }

        setText(
            "ph-condition",
            ph < 6 ? "Acidic" :
            ph <= 7 ? "Near neutral" :
            "Alkaline"
        );
    }

    // AIR TEMPERATURE
    const airTemp = getValue(data.airTemperature);

    if (airTemp !== null) {
        const level = Math.max(0, Math.min(100, (airTemp / 60) * 100));

        setText("live-air-temperature", airTemp + "°C");
        setHeight("air-temp-fill", level);
        setText("air-temp-condition", "Current air temperature");
    }

    // AIR HUMIDITY
    const humidity = getValue(data.airHumidity);

    if (humidity !== null) {
        const level = Math.max(0, Math.min(100, humidity));

        setText("live-humidity", humidity + "%");
        setHeight("humidity-fill", level);

        setText(
            "humidity-condition",
            humidity < 30 ? "Low humidity" :
            humidity < 70 ? "Moderate humidity" :
            "High humidity"
        );
    }
}


// DISPLAY WATER PUMP AND DRIP IRRIGATION STATUS
function updateIrrigationStatus(data) {

    // WATER PUMP
    const pumpStatus = String(data.pumpStatus || "OFF").toUpperCase();

    const pumpIndicator = document.getElementById("pump-indicator");
    const pumpText = document.getElementById("pump-status");
    const pumpLogo = document.getElementById("pump-logo");

    if (pumpIndicator) {
        pumpIndicator.textContent = pumpStatus;
        pumpIndicator.classList.toggle("valve-on", pumpStatus === "ON");
        pumpIndicator.classList.toggle("valve-off", pumpStatus !== "ON");
    }

    if (pumpText) {
        pumpText.textContent = pumpStatus === "ON"
            ? "Water pump is currently running."
            : "Water pump is currently OFF.";
    }

    if (pumpLogo) {
        pumpLogo.classList.toggle("active", pumpStatus === "ON");
    }


    // DRIP IRRIGATION
    const irrigationStatus = String(data.irrigationStatus || "OFF").toUpperCase();

    const valveIndicator = document.getElementById("valve-indicator");
    const irrigationText = document.getElementById("irrigation-status");
    const dripLogo = document.getElementById("drip-logo");

    if (valveIndicator) {
        valveIndicator.textContent = irrigationStatus;
        valveIndicator.classList.toggle("valve-on", irrigationStatus === "ON");
        valveIndicator.classList.toggle("valve-off", irrigationStatus !== "ON");
    }

    if (irrigationText) {
        irrigationText.textContent = irrigationStatus === "ON"
            ? "Drip irrigation is currently active."
            : "Drip irrigation is currently inactive.";
    }

    if (dripLogo) {
        dripLogo.classList.toggle("active", irrigationStatus === "ON");
    }
}


// CREATE ONE SENSOR GRAPH
function createSensorChart(canvasId, label, color, field, yAxisSettings) {

    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") {
        console.error("Chart not found:", canvasId);
        return;
    }

    sensorCharts[field] = new Chart(canvas, {

        type: "line",

        data: {
            labels: [],

            datasets: [{
                label: label,
                data: [],
                borderColor: color,
                backgroundColor: color + "20",
                borderWidth: 2.5,
                fill: true,
                tension: 0.35,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointBackgroundColor: color,
                pointBorderColor: "#ffffff",
                pointBorderWidth: 1.5,
                spanGaps: false
            }]
        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                intersect: false,
                mode: "index"
            },

            plugins: {
                legend: {
                    display: true,
                    position: "top"
                }
            },

            scales: {

                x: {
                    ticks: {
                        maxTicksLimit: 6
                    }
                },

                y: yAxisSettings

            }

        }

    });
}


// CREATE ALL FIVE SENSOR GRAPHS
function createAllSensorCharts() {

    createSensorChart(
        "moistureChart",
        "Soil Moisture (%)",
        "#16a34a",
        "soilMoisture",
        {
            beginAtZero: true,
            max: 100
        }
    );

    createSensorChart(
        "soilTemperatureChart",
        "Soil Temperature (°C)",
        "#f97316",
        "soilTemperature",
        {
            beginAtZero: true
        }
    );

    createSensorChart(
        "soilPHChart",
        "Soil pH",
        "#8b5cf6",
        "soilPH",
        {
            min: 0,
            max: 14
        }
    );

    createSensorChart(
        "airTemperatureChart",
        "Air Temperature (°C)",
        "#ef4444",
        "airTemperature",
        {
            beginAtZero: true
        }
    );

    createSensorChart(
        "airHumidityChart",
        "Air Humidity (%)",
        "#0ea5e9",
        "airHumidity",
        {
            beginAtZero: true,
            max: 100
        }
    );

}


// UPDATE ALL FIVE GRAPHS
function updateAllSensorCharts(readings) {

    // DISPLAY THE LATEST 20 READINGS
    const recentReadings = readings.slice(-20);

    const labels = recentReadings.map(function (reading) {

        return new Date(
            Number(reading.recordedAt)
        ).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        });

    });

    // UPDATE EACH SENSOR GRAPH
    Object.keys(sensorCharts).forEach(function (field) {

        const chart = sensorCharts[field];

        const values = recentReadings.map(function (reading) {

            const value = reading[field];

            return value !== undefined &&
                   value !== null &&
                   Number.isFinite(Number(value))
                ? Number(value)
                : null;

        });

        chart.data.labels = labels;
        chart.data.datasets[0].data = values;

        chart.update();

    });

}

