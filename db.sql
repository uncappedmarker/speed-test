CREATE DATABASE `zamboni` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

CREATE TABLE `machines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `machine` varchar(45) DEFAULT NULL,
  `description` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `test_failures` (
  `id` int NOT NULL AUTO_INCREMENT,
  `from_machine` int DEFAULT NULL,
  `test_timestamp` datetime DEFAULT NULL,
  `uuid` varchar(255) DEFAULT NULL,
  `error_message` text,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7903 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `test_results` (
  `id` int NOT NULL AUTO_INCREMENT,
  `download` decimal(40,3) NOT NULL,
  `upload` decimal(40,3) NOT NULL,
  `ping` decimal(40,3) NOT NULL,
  `isp` varchar(255) NOT NULL,
  `from_machine` int NOT NULL,
  `uuid` varchar(255) NOT NULL,
  `test_timestamp` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=28364 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `test_results_backup` (
  `id` int NOT NULL AUTO_INCREMENT,
  `download` decimal(40,3) NOT NULL,
  `upload` decimal(40,3) NOT NULL,
  `ping` decimal(40,3) NOT NULL,
  `isp` varchar(255) NOT NULL,
  `timestamp` varchar(255) NOT NULL,
  `from_machine` int NOT NULL,
  `uuid` varchar(255) NOT NULL,
  `test_timestamp` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=13705 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
