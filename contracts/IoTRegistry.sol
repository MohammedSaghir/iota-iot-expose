// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

/// @title Registre de capteurs de température sur IOTA EVM
contract IoTRegistry {
    int16 public constant ALERT_THRESHOLD = 800; // 8,00 °C, seuil pédagogique.

    struct Device {
        address owner;
        address reporter;
        bool active;
        string serial;
        string label;
        uint256 readingCount;
    }

    struct Reading {
        int16 centiCelsius;
        uint64 recordedAt;
        bool alert;
    }

    error InvalidSerial();
    error InvalidLabel();
    error InvalidReporter();
    error DuplicateSerial();
    error UnknownDevice();
    error UnknownReading();
    error NotOwner();
    error NotReporter();
    error DeviceInactive();
    error InvalidTemperature();

    event DeviceRegistered(uint256 indexed id, address indexed owner, address indexed reporter, string serial);
    event DeviceStatusChanged(uint256 indexed id, bool active);
    event ReporterChanged(uint256 indexed id, address indexed reporter);
    event ReadingRecorded(uint256 indexed id, uint256 indexed sequence, address indexed reporter, int16 centiCelsius, uint64 recordedAt, bool alert);

    uint256 public deviceCount;
    mapping(uint256 => Device) private devices;
    mapping(address => mapping(string => uint256)) private serialIds;
    mapping(uint256 => mapping(uint256 => Reading)) private readings;

    /// @notice Attribue la gestion au signataire et la publication à l'adresse du capteur.
    function registerDevice(string calldata serial, string calldata label, address reporter) external returns (uint256 id) {
        bytes memory characters = bytes(serial);
        if (characters.length == 0 || characters.length > 24) revert InvalidSerial();
        for (uint256 i = 0; i < characters.length; ++i) {
            bytes1 c = characters[i];
            if (!(c >= 0x41 && c <= 0x5a) && !(c >= 0x30 && c <= 0x39) && c != 0x2d) revert InvalidSerial();
        }
        if (bytes(label).length == 0 || bytes(label).length > 64) revert InvalidLabel();
        if (reporter == address(0)) revert InvalidReporter();
        if (serialIds[msg.sender][serial] != 0) revert DuplicateSerial();

        id = ++deviceCount;
        serialIds[msg.sender][serial] = id;
        devices[id] = Device(msg.sender, reporter, true, serial, label, 0);
        emit DeviceRegistered(id, msg.sender, reporter, serial);
    }

    /// @notice Suspend ou réactive l'objet en conservant l'historique.
    function setActive(uint256 id, bool active) external {
        Device storage device = getDeviceInternal(id);
        if (msg.sender != device.owner) revert NotOwner();
        device.active = active;
        emit DeviceStatusChanged(id, active);
    }

    /// @notice Remplace l'adresse qui signe les relevés du capteur.
    function setReporter(uint256 id, address reporter) external {
        Device storage device = getDeviceInternal(id);
        if (msg.sender != device.owner) revert NotOwner();
        if (reporter == address(0)) revert InvalidReporter();
        device.reporter = reporter;
        emit ReporterChanged(id, reporter);
    }

    /// @notice Enregistre un relevé en centièmes de degré, signé par le capteur associé.
    function recordTemperature(uint256 id, int16 centiCelsius) external {
        Device storage device = getDeviceInternal(id);
        if (msg.sender != device.reporter) revert NotReporter();
        if (!device.active) revert DeviceInactive();
        if (centiCelsius < -5000 || centiCelsius > 10000) revert InvalidTemperature();

        uint256 sequence = ++device.readingCount;
        uint64 recordedAt = uint64(block.timestamp);
        bool alert = centiCelsius >= ALERT_THRESHOLD;
        readings[id][sequence] = Reading(centiCelsius, recordedAt, alert);
        emit ReadingRecorded(id, sequence, msg.sender, centiCelsius, recordedAt, alert);
    }

    function getDevice(uint256 id) external view returns (Device memory) {
        return getDeviceInternal(id);
    }

    function getReading(uint256 id, uint256 sequence) external view returns (Reading memory) {
        if (sequence == 0 || sequence > getDeviceInternal(id).readingCount) revert UnknownReading();
        return readings[id][sequence];
    }

    function getDeviceInternal(uint256 id) private view returns (Device storage device) {
        device = devices[id];
        if (device.owner == address(0)) revert UnknownDevice();
    }
}
